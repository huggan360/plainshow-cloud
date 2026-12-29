<?php

declare(strict_types=1);

namespace OCA\PlainShow\Migration;

use Closure;
use OCP\DB\ISchemaWrapper;
use OCP\DB\Types;
use OCP\Migration\IOutput;
use OCP\Migration\SimpleMigrationStep;

/** An album's own cover and order. */
class Version1002Date20261230000000 extends SimpleMigrationStep {
    public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
        /** @var ISchemaWrapper $schema */
        $schema = $schemaClosure();
        // Repair\Cleanup renames photos_albums after this, so either name may be there.
        foreach (['plainshow_albums', 'photos_albums'] as $name) {
            if (!$schema->hasTable($name)) {
                continue;
            }
            $albums = $schema->getTable($name);
            if (!$albums->hasColumn('cover')) {
                $albums->addColumn('cover', Types::BIGINT, ['notnull' => true, 'default' => 0]);
            }
            if (!$albums->hasColumn('sort')) {
                $albums->addColumn('sort', Types::STRING, ['notnull' => true, 'length' => 12, 'default' => 'newest']);
            }
        }
        return $schema;
    }
}
