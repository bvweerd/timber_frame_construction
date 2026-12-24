<?php

declare(strict_types=1);

namespace OCA\TimberFrameConstruction\AppInfo;

use OCA\Files\Event\LoadAdditionalScriptsEvent;
use OCA\TimberFrameConstruction\Direct\Listener;
use OCP\AppFramework\App;
use OCP\AppFramework\Bootstrap\IBootContext;
use OCP\AppFramework\Bootstrap\IBootstrap;
use OCP\AppFramework\Bootstrap\IRegistrationContext;
use OCP\DirectEditing\RegisterDirectEditorEvent;
use OCP\Files\Events\Node\NodeCopiedEvent;
use OCP\Files\Events\Node\NodeCreatedEvent;
use OCP\Files\Events\Node\NodeRenamedEvent;
use OCP\Files\Events\Node\NodeWrittenEvent;

class Application extends App implements IBootstrap {
	public const APP_ID = 'timber_frame_construction';
	/** The end of the file names, and the file type that Nextcloud gives them (Direct/Listener.php). */
	public const EXT = '.timberframe.json', MIME = 'application/x-timberframe';
	/** The folder with pictures beside the plans, if this app has one. */
	public const PHOTOS = '';
	/** Texts of l10n/. */
	public const NAME = 'Timber frame', NEW = 'New timber frame building', OPEN = 'Open in Timber frame';

	public function __construct(array $urlParams = []) {
		parent::__construct(self::APP_ID, $urlParams);
	}

	public function register(IRegistrationContext $context): void {
		foreach ([RegisterDirectEditorEvent::class, LoadAdditionalScriptsEvent::class, NodeWrittenEvent::class, NodeCreatedEvent::class, NodeRenamedEvent::class, NodeCopiedEvent::class] as $event) {
			$context->registerEventListener($event, Listener::class);
		}
	}

	public function boot(IBootContext $context): void {
	}
}
