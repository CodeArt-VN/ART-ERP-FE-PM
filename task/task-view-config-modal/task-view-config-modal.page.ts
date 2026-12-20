import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { ModalController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';

@Component({
	selector: 'app-task-view-config-modal',
	templateUrl: './task-view-config-modal.page.html',
	styleUrls: ['./task-view-config-modal.page.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class TaskViewConfigModalPage extends PageBase {
	@Input() page: any;

	constructor(public modalController: ModalController) {
		super();
		this.pageConfig.isDetailPage = true;
		this.pageConfig.showSpinner = false;
	}

	ngOnInit() {
		this.pageConfig.showSpinner = false;
	}

	closeKeep() {
		this.modalController.dismiss(null, 'applied');
	}

	cancelRestore() {
		this.modalController.dismiss(null, 'cancel');
	}

	resetViewSettings() {
		this.page?.resetViewSettings?.();
	}
}
