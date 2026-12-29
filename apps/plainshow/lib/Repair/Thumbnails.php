<?php

declare(strict_types=1);

namespace OCA\PlainShow\Repair;

use OCA\PlainShow\BackgroundJob\TidyThumbnails;
use OCP\BackgroundJob\IJobList;
use OCP\IConfig;
use OCP\Migration\IOutput;
use OCP\Migration\IRepairStep;

/**
 * Thumbnails that look after themselves, set up on install and update. The
 * engine keeps a copy as large as 4096 pixels of every photo, for ever; the
 * largest anything here shows is 2048. Values an administrator set stay.
 */
class Thumbnails implements IRepairStep {
    public const LARGEST = 2048;

    public function __construct(
        private IConfig $config,
        private IJobList $jobs,
    ) {
    }

    public function getName(): string {
        return 'PlainShow Cloud: thumbnails that clean up after themselves';
    }

    public function run(IOutput $output): void {
        foreach (['preview_max_x' => self::LARGEST, 'preview_max_y' => self::LARGEST, 'preview_expiration_days' => 180] as $key => $value) {
            if ($this->config->getSystemValue($key, null) === null) {
                $this->config->setSystemValue($key, $value);
                $output->info("$key is now $value");
            }
        }
        if (!$this->jobs->has(TidyThumbnails::class, null)) {
            $this->jobs->add(TidyThumbnails::class);
        }
    }
}
