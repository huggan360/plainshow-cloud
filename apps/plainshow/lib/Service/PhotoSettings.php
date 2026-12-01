<?php

declare(strict_types=1);

namespace OCA\PlainShow\Service;

use OCP\Files\Folder;
use OCP\Files\IRootFolder;
use OCP\Files\NotFoundException;
use OCP\IConfig;
use RuntimeException;

/**
 * The folder someone keeps their photos in. Photos on plainshow.se and on
 * PlainShow OS show only what is inside it (and its subfolders). Empty means
 * the whole Cloud, which is how Photos worked before a folder was chosen.
 * Phone backups (auto upload) may go to another folder; that is the phone's
 * own setting.
 */
class PhotoSettings {
    private const KEY = 'photos_folder';

    public function __construct(
        private IConfig $config,
        private IRootFolder $root,
    ) {
    }

    /** "" for the whole Cloud, else a path such as "/Photos". */
    public function folder(string $account): string {
        $folder = (string)$this->config->getUserValue($account, 'plainshow', self::KEY, '');
        if ($folder === '') {
            return '';
        }
        // A folder that was renamed or removed falls back to the whole Cloud.
        try {
            return $this->root->getUserFolder($account)->get($folder) instanceof Folder ? $folder : '';
        } catch (NotFoundException) {
            return '';
        }
    }

    /** @return array{folder: string} */
    public function describe(string $account): array {
        return ['folder' => $this->folder($account)];
    }

    /** @return array{folder: string} */
    public function choose(string $account, string $folder): array {
        $folder = '/' . trim(str_replace('\\', '/', $folder), '/');
        if ($folder === '/') {
            $this->config->deleteUserValue($account, 'plainshow', self::KEY);
            return ['folder' => ''];
        }
        if (str_contains($folder, '/../') || str_ends_with($folder, '/..')) {
            throw new RuntimeException(\PlainShow\Kit\Lang::t('That is not a folder in your Cloud.'));
        }
        try {
            $node = $this->root->getUserFolder($account)->get($folder);
        } catch (NotFoundException) {
            throw new RuntimeException(\PlainShow\Kit\Lang::t('That folder does not exist.'));
        }
        if (!$node instanceof Folder) {
            throw new RuntimeException(\PlainShow\Kit\Lang::t('Choose a folder, not a file.'));
        }
        $this->config->setUserValue($account, 'plainshow', self::KEY, $folder);
        return ['folder' => $folder];
    }
}
