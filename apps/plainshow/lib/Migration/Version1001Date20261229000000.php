<?php

declare(strict_types=1);

namespace OCA\PlainShow\Migration;

use Closure;
use OCP\DB\ISchemaWrapper;
use OCP\DB\Types;
use OCP\Migration\IOutput;
use OCP\Migration\SimpleMigrationStep;

/** The photo albums on a new Cloud. One that was Nextcloud before keeps its own: Repair\Cleanup renames them. */
class Version1001Date20261229000000 extends SimpleMigrationStep {
    public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
        /** @var ISchemaWrapper $schema */
        $schema = $schemaClosure();
        if ($schema->hasTable('photos_albums') || $schema->hasTable('plainshow_albums')) {
            return null;
        }
        $albums = $schema->createTable('plainshow_albums');
        $albums->addColumn('album_id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
        $albums->addColumn('name', Types::STRING, ['notnull' => true, 'length' => 255]);
        $albums->addColumn('user', Types::STRING, ['notnull' => true, 'length' => 255]);
        $albums->addColumn('created', Types::BIGINT, ['notnull' => true]);
        $albums->addColumn('location', Types::STRING, ['notnull' => false, 'length' => 255]);
        $albums->addColumn('last_added_photo', Types::BIGINT, ['notnull' => true]);
        $albums->setPrimaryKey(['album_id']);
        $albums->addIndex(['user'], 'ps_albums_user');

        $files = $schema->createTable('plainshow_album_files');
        $files->addColumn('album_file_id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
        $files->addColumn('album_id', Types::BIGINT, ['notnull' => true]);
        $files->addColumn('file_id', Types::BIGINT, ['notnull' => true]);
        $files->addColumn('added', Types::BIGINT, ['notnull' => true]);
        $files->addColumn('owner', Types::STRING, ['notnull' => false, 'length' => 64]);
        $files->setPrimaryKey(['album_file_id']);
        $files->addUniqueIndex(['album_id', 'file_id'], 'ps_album_files');

        $people = $schema->createTable('plainshow_album_collabs');
        $people->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
        $people->addColumn('album_id', Types::BIGINT, ['notnull' => true]);
        $people->addColumn('collaborator_id', Types::STRING, ['notnull' => true, 'length' => 64]);
        $people->addColumn('collaborator_type', Types::INTEGER, ['notnull' => true]);
        $people->setPrimaryKey(['id']);
        $people->addUniqueIndex(['album_id', 'collaborator_id', 'collaborator_type'], 'ps_album_people');
        return $schema;
    }
}
