<?php

declare(strict_types=1);

namespace OCA\PlainShow\Controller;

use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\FrontpageRoute;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\JSONResponse;
use OCP\Files\Folder;
use OCP\Files\IRootFolder;
use OCP\Files\NotFoundException;
use OCP\IRequest;
use OCP\IUserSession;

/**
 * Your unfinished big uploads. WebDAV will not list the uploads folder, so
 * the upload panel asks here which upload folders exist and picks up the one
 * that belongs to a file it uploads again.
 */
class UploadsController extends Controller {
    public function __construct(
        string $appName,
        IRequest $request,
        private IUserSession $session,
        private IRootFolder $root,
    ) {
        parent::__construct($appName, $request);
    }

    #[NoAdminRequired]
    #[NoCSRFRequired]
    #[FrontpageRoute(verb: 'GET', url: '/api/web/uploads')]
    public function index(): JSONResponse {
        $user = $this->session->getUser();
        if ($user === null) {
            return new JSONResponse(['message' => \PlainShow\Kit\Lang::t('Sign in again to continue.')], Http::STATUS_UNAUTHORIZED);
        }
        try {
            $uploads = $this->root->getUserFolder($user->getUID())->getParent()->get('uploads');
        } catch (NotFoundException) {
            return new JSONResponse(['uploads' => []]);
        }
        if (!$uploads instanceof Folder) {
            return new JSONResponse(['uploads' => []]);
        }
        $folders = array_filter($uploads->getDirectoryListing(), fn ($node) => $node instanceof Folder);
        return new JSONResponse(['uploads' => array_values(array_map(fn (Folder $folder) => $folder->getName(), $folders))]);
    }
}
