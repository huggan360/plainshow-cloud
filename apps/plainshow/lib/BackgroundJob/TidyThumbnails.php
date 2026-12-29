<?php

declare(strict_types=1);

namespace OCA\PlainShow\BackgroundJob;

use OC\Preview\PreviewService;
use OCA\PlainShow\Repair\Thumbnails;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\BackgroundJob\TimedJob;
use OCP\DB\QueryBuilder\IQueryBuilder;
use OCP\Files\Config\IUserMountCache;
use OCP\Files\File;
use OCP\Files\IRootFolder;
use OCP\IConfig;
use OCP\IDBConnection;
use OCP\IPreview;
use Psr\Log\LoggerInterface;
use Throwable;

/**
 * Keeps thumbnails small. A photo whose stored copy is larger than anything
 * shows gets a smaller one, a few at a time so a small server stays quick, and
 * all thumbnails together stay under a limit: the oldest go first and are made
 * again when somebody looks. The engine's own jobs remove thumbnails that are
 * old or whose photo is gone.
 */
class TidyThumbnails extends TimedJob {
    private const SECONDS = 45;

    public function __construct(
        ITimeFactory $time,
        private IDBConnection $db,
        private IConfig $config,
        private IPreview $previews,
        private PreviewService $service,
        private IRootFolder $root,
        private IUserMountCache $mounts,
        private LoggerInterface $log,
    ) {
        parent::__construct($time);
        $this->setInterval(5 * 60);
    }

    protected function run($argument): void {
        $until = $this->time->getTime() + self::SECONDS;
        $this->shrink($until);
        $this->limit($until);
    }

    private function shrink(int $until): void {
        $x = $this->config->getSystemValueInt('preview_max_x', Thumbnails::LARGEST);
        $y = $this->config->getSystemValueInt('preview_max_y', Thumbnails::LARGEST);
        if ($x <= 0 || $y <= 0) {
            return; // no limit wanted
        }
        $q = $this->db->getQueryBuilder();
        $ids = $q->selectDistinct('file_id')->from('previews')
            ->where($q->expr()->orX(
                $q->expr()->gt('width', $q->createNamedParameter($x, IQueryBuilder::PARAM_INT)),
                $q->expr()->gt('height', $q->createNamedParameter($y, IQueryBuilder::PARAM_INT)),
            ))->setMaxResults(200)->executeQuery()->fetchAll(\PDO::FETCH_COLUMN);
        foreach ($ids as $id) {
            if ($this->time->getTime() >= $until) {
                return;
            }
            $this->forget((int)$id);
            try {
                // Made again at once, so the timeline stays as quick as it was.
                $file = $this->file((int)$id);
                if ($file !== null) {
                    $this->previews->getPreview($file, 256, 256, true);
                }
            } catch (Throwable $error) {
                $this->log->info('No new thumbnail for file ' . $id . ': ' . $error->getMessage(), ['app' => 'plainshow']);
            }
        }
    }

    /** `plainshow.thumbnails_gb` in config.php; 0 for no limit. Else a twentieth of the drive, 2 to 20 GB. */
    private function limit(int $until): void {
        $wanted = $this->config->getSystemValue('plainshow.thumbnails_gb', null);
        $drive = (float)@disk_total_space($this->config->getSystemValueString('datadirectory'));
        $most = is_numeric($wanted) ? (float)$wanted * 1e9 : min(20e9, max(2e9, $drive / 20));
        if ($most <= 0) {
            return;
        }
        $q = $this->db->getQueryBuilder();
        $over = (float)$q->select($q->func()->sum('size'))->from('previews')->executeQuery()->fetchOne() - $most;
        while ($over > 0 && $this->time->getTime() < $until) {
            $q = $this->db->getQueryBuilder();
            $rows = $q->select('file_id')->selectAlias($q->func()->sum('size'), 'total')->selectAlias($q->func()->max('mtime'), 'last')
                ->from('previews')->groupBy('file_id')->orderBy('last', 'ASC')->setMaxResults(100)->executeQuery()->fetchAll();
            if ($rows === []) {
                return;
            }
            foreach ($rows as $row) {
                if ($over <= 0) {
                    return;
                }
                $this->forget((int)$row['file_id']);
                $over -= (float)$row['total'];
            }
        }
    }

    private function forget(int $fileId): void {
        foreach (iterator_to_array($this->service->getAvailablePreviewsForFile($fileId), false) as $preview) {
            $this->service->deletePreview($preview);
        }
    }

    private function file(int $fileId): ?File {
        foreach ($this->mounts->getMountsForFileId($fileId) as $mount) {
            $file = $this->root->getUserFolder($mount->getUser()->getUID())->getFirstNodeById($fileId);
            if ($file instanceof File) {
                return $file;
            }
        }
        return null;
    }
}
