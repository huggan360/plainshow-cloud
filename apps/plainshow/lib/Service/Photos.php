<?php

declare(strict_types=1);

namespace OCA\PlainShow\Service;

use OCP\DB\QueryBuilder\IQueryBuilder;
use OCP\Files\IRootFolder;
use OCP\IDBConnection;
use RuntimeException;

/**
 * Every picture and video someone owns, by when it was taken (the camera's
 * date, kept in the files metadata as photos-original_date_time), else by
 * when the file changed. Read straight from the file index: fast for tens of
 * thousands of photos.
 */
class Photos {
    public const TAKEN = 'photos-original_date_time';

    public function __construct(
        private IDBConnection $db,
        private IRootFolder $root,
        private PhotoSettings $settings,
    ) {
    }

    private function storage(string $account): int {
        return $this->root->getUserFolder($account)->getStorage()->getCache()->getNumericStorageId();
    }

    /** files/% for the whole Cloud, files/<photo folder>/% when one is chosen. */
    private function prefix(string $account): string {
        $folder = trim($this->settings->folder($account), '/');
        return $folder === '' ? 'files/%' : 'files/' . $this->db->escapeLikeParameter($folder) . '/%';
    }

    private function base(string $account, ?string $path = null, bool $deep = true): IQueryBuilder {
        $q = $this->db->getQueryBuilder();
        $q->from('filecache', 'f')
            ->innerJoin('f', 'mimetypes', 'm', $q->expr()->eq('m.id', 'f.mimetype'))
            ->leftJoin('f', 'files_metadata_index', 'i', $q->expr()->andX(
                $q->expr()->eq('i.file_id', 'f.fileid'),
                $q->expr()->eq('i.meta_key', $q->createNamedParameter(self::TAKEN)),
            ))
            ->where($q->expr()->eq('f.storage', $q->createNamedParameter($this->storage($account), IQueryBuilder::PARAM_INT)))
            ->andWhere($q->expr()->like('f.path', $q->createNamedParameter($path ?? $this->prefix($account))))
            ->andWhere($q->expr()->orX(
                $q->expr()->like('m.mimetype', $q->createNamedParameter('image/%')),
                $q->expr()->like('m.mimetype', $q->createNamedParameter('video/%')),
            ));
        if ($path !== null && !$deep) {
            $q->andWhere($q->expr()->notLike('f.path', $q->createNamedParameter($path . '/%')));
        }
        return $q;
    }

    private const TIME = 'COALESCE(i.meta_value_int, f.mtime)';

    private function fields(IQueryBuilder $q): IQueryBuilder {
        return $q->select('f.fileid', 'f.path', 'f.name', 'f.etag', 'f.mtime', 'f.size', 'm.mimetype')
            ->selectAlias($q->createFunction(self::TIME), 'taken')
            ->orderBy('taken', 'DESC')->addOrderBy('f.fileid', 'DESC');
    }

    private function item(array $row): array {
        return [
            'id' => (int)$row['fileid'],
            'path' => substr((string)$row['path'], strlen('files/')),
            'name' => (string)$row['name'],
            'mime' => (string)$row['mimetype'],
            'etag' => (string)$row['etag'],
            'size' => (int)$row['size'],
            'modified' => (int)$row['mtime'] * 1000,
            'taken' => (int)$row['taken'] * 1000,
        ];
    }

    /** Everything taken from $from up to $to (seconds), to select a month in one go. */
    public function range(string $account, int $from, int $to): array {
        $q = $this->fields($this->base($account));
        $q->andWhere($q->expr()->gte($q->createFunction(self::TIME), $q->createNamedParameter($from, IQueryBuilder::PARAM_INT)))
            ->andWhere($q->expr()->lt($q->createFunction(self::TIME), $q->createNamedParameter($to, IQueryBuilder::PARAM_INT)))
            ->setMaxResults(20000);
        return array_map($this->item(...), $q->executeQuery()->fetchAll());
    }

    /**
     * One folder inside the photo folder ('' is the photo folder itself): the
     * photos in it and its folders, each with how many photos it holds.
     */
    public function folder(string $account, string $path): array {
        $at = $this->inside($account, $path);
        $like = $this->db->escapeLikeParameter($at) . '/%';
        $q = $this->fields($this->base($account, $like, false))->setMaxResults(20000);
        $photos = array_map($this->item(...), $q->executeQuery()->fetchAll());

        $q = $this->base($account, $like);
        $name = "SUBSTRING_INDEX(SUBSTRING(f.path, " . (mb_strlen($at) + 2) . "), '/', 1)";
        $q->selectAlias($q->createFunction($name), 'folder')
            ->selectAlias($q->func()->count('f.fileid'), 'count')
            ->selectAlias($q->func()->max('f.fileid'), 'cover')
            ->andWhere($q->expr()->like('f.path', $q->createNamedParameter($like . '/%')))
            ->groupBy('folder')->orderBy('folder', 'ASC');
        $folders = array_map(fn (array $row) => [
            'name' => (string)$row['folder'], 'path' => ltrim(trim($path, '/') . '/' . $row['folder'], '/'),
            'count' => (int)$row['count'], 'cover' => (int)$row['cover'],
        ], $q->executeQuery()->fetchAll());
        return ['folders' => $folders, 'photos' => $photos];
    }

    /** The ids of every photo in a folder of the photo folder, with its subfolders. */
    public function idsIn(string $account, string $path): array {
        $q = $this->base($account, $this->db->escapeLikeParameter($this->inside($account, $path)) . '/%');
        return array_map('intval', $q->select('f.fileid')->executeQuery()->fetchAll(\PDO::FETCH_COLUMN));
    }

    /** Which of these files are photos or videos of the account's own. */
    public function own(string $account, array $ids): array {
        $out = [];
        foreach (array_chunk($ids, 500) as $chunk) {
            $q = $this->base($account, 'files/%');
            $q->select('f.fileid')->andWhere($q->expr()->in('f.fileid', $q->createNamedParameter($chunk, IQueryBuilder::PARAM_INT_ARRAY)));
            array_push($out, ...array_map('intval', $q->executeQuery()->fetchAll(\PDO::FETCH_COLUMN)));
        }
        return $out;
    }

    private function inside(string $account, string $path): string {
        $parts = array_filter(explode('/', $path), fn (string $part) => $part !== '');
        if (array_intersect($parts, ['.', '..']) !== []) {
            throw new RuntimeException(\PlainShow\Kit\Lang::t('That folder does not exist.'));
        }
        return implode('/', array_filter(['files', trim($this->settings->folder($account), '/'), ...$parts], fn (string $part) => $part !== ''));
    }

    /**
     * A page of the timeline, newest first. $before is the cursor from the
     * last page: "<taken>:<fileid>".
     *
     * @return array{items: list<array>, next: ?string}
     */
    public function page(string $account, ?string $before, int $limit = 200): array {
        $q = $this->base($account);
        $taken = self::TIME;
        $this->fields($q)->setMaxResults($limit);
        if ($before !== null && preg_match('/^(-?\d+):(\d+)$/', $before, $m)) {
            $q->andWhere($q->expr()->orX(
                $q->expr()->lt($q->createFunction($taken), $q->createNamedParameter((int)$m[1], IQueryBuilder::PARAM_INT)),
                $q->expr()->andX(
                    $q->expr()->eq($q->createFunction($taken), $q->createNamedParameter((int)$m[1], IQueryBuilder::PARAM_INT)),
                    $q->expr()->lt('f.fileid', $q->createNamedParameter((int)$m[2], IQueryBuilder::PARAM_INT)),
                ),
            ));
        }
        $rows = $q->executeQuery()->fetchAll();
        $items = array_map($this->item(...), $rows);
        $last = end($rows);
        return ['items' => $items, 'next' => count($rows) === $limit && $last ? $last['taken'] . ':' . $last['fileid'] : null];
    }

    /** How many photos per month (UTC, as the pages count), newest first, for jumping through the timeline. */
    public function months(string $account): array {
        $q = $this->base($account);
        $month = "DATE_FORMAT(DATE_ADD('1970-01-01', INTERVAL " . self::TIME . " SECOND), '%Y-%m')";
        $q->selectAlias($q->createFunction($month), 'month')
            ->selectAlias($q->func()->count('f.fileid'), 'count')
            ->groupBy('month')->orderBy('month', 'DESC');
        return array_map(fn (array $row) => ['month' => (string)$row['month'], 'count' => (int)$row['count']], $q->executeQuery()->fetchAll());
    }
}
