<?php

declare(strict_types=1);

namespace OCA\PlainShow\Controller;

use OCA\PlainShow\Service\PhotoSettings;
use OCA\PlainShow\Service\Photos;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\ApiRoute;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\OCSController;
use OCP\IRequest;
use OCP\IUserSession;
use RuntimeException;

/**
 * Photos for apps (PlainShow OS): the same timeline and photo folder as the
 * Photos page, at /ocs/v2.php/apps/plainshow/api/v1/photos..., signed in with
 * the app's Cloud password. Previews come from core's /index.php/core/preview.
 */
class PhotosApiController extends OCSController {
    public function __construct(
        string $appName,
        IRequest $request,
        private IUserSession $session,
        private Photos $photos,
        private PhotoSettings $settings,
    ) {
        parent::__construct($appName, $request);
    }

    private function me(): string {
        return $this->session->getUser()->getUID();
    }

    /** A page of the timeline, newest first; pass `next` back as `before`. */
    #[NoAdminRequired]
    #[ApiRoute(verb: 'GET', url: '/api/v1/photos')]
    public function timeline(?string $before = null, int $limit = 200): DataResponse {
        return new DataResponse($this->photos->page($this->me(), $before, max(20, min(500, $limit))));
    }

    /** How many photos each month has, newest first. */
    #[NoAdminRequired]
    #[ApiRoute(verb: 'GET', url: '/api/v1/photos/months')]
    public function months(): DataResponse {
        return new DataResponse($this->photos->months($this->me()));
    }

    #[NoAdminRequired]
    #[ApiRoute(verb: 'GET', url: '/api/v1/photos/settings')]
    public function settings(): DataResponse {
        return new DataResponse($this->settings->describe($this->me()));
    }

    #[NoAdminRequired]
    #[ApiRoute(verb: 'PUT', url: '/api/v1/photos/settings')]
    public function chooseFolder(string $folder = ''): DataResponse {
        try {
            return new DataResponse($this->settings->choose($this->me(), $folder));
        } catch (RuntimeException $error) {
            return new DataResponse(['message' => $error->getMessage()], Http::STATUS_BAD_REQUEST);
        }
    }
}
