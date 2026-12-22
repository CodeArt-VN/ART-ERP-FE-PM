import { Component, EventEmitter, Input, Output, SimpleChanges, ViewEncapsulation, ChangeDetectionStrategy } from '@angular/core';
import { NavController, ModalController, AlertController, LoadingController, PopoverController } from '@ionic/angular/lazy';
import { EnvService } from 'src/app/services/core/env.service';
import { BRA_BranchProvider, PM_TaskProvider } from 'src/app/services/static/services.service';
import { Location } from '@angular/common';
import { PageBase } from 'src/app/page-base';
import { environment } from 'src/environments/environment';
import { lib } from 'src/app/services/static/global-functions';

@Component({
	selector: 'app-list',
	templateUrl: 'list.component.html',
	styleUrls: ['list.component.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class ListComponent extends PageBase {
	@Input() items: any;
	@Input() page: any;
	@Input() statusList: any;
	@Input() typeList: any;

	itemsState: any = [];
	itemsView = [];
	isAllRowOpened = true;

	showMembersColumn = true;
	showEndDateColumn = true;
	showDurationColumn = true;

	/** Status codes → high-contrast Ionic badge colors (In review must not look flat/dark). */
	statusBadgeColorMap: Record<string, string> = {
		Open: 'primary',
		InProgress: 'secondary',
		'In progress': 'secondary',
		InReview: 'warning',
		'In review': 'warning',
		Done: 'success',
		Closed: 'medium',
	};

	constructor(
		public pageProvider: PM_TaskProvider,
		public branchProvider: BRA_BranchProvider,
		public modalController: ModalController,
		public popoverCtrl: PopoverController,
		public alertCtrl: AlertController,
		public loadingController: LoadingController,
		public env: EnvService,
		public navCtrl: NavController,
		public location: Location
	) {
		super();
	}

	ngOnChanges(changes: SimpleChanges) {
		if (changes['items'] && this.items && this.items.length) {
			this.loadedData(null);
		}
	}

	preLoadData(event?: any): void {
		this.loadedData(event);
	}

	loadedData(event) {
		(this.items || []).forEach((i) => {
			i.Avatar = i._Staff?.Code ? environment.staffAvatarsServer + i._Staff?.Code + '.jpg' : 'assets/avartar-empty.jpg';
			i.Email = i._Staff?.Email ? i._Staff?.Email.replace(environment.loginEmail, '') : '';
			i.StatusText = lib.getAttrib(i.Status, this.statusList, 'Name', i.Status || '--', 'Code');
			const rawColor = lib.getAttrib(i.Status, this.statusList, 'Color', '', 'Code');
			i.StatusColor = this.resolveStatusBadgeColor(i.Status, i.StatusText, rawColor);
			i.TypeText = lib.getAttrib(i.Type, this.typeList, 'Name', '--', 'Code');
			i.TypeIcon = lib.getAttrib(i.Type, this.typeList, 'Icon', 'flash', 'Code');
			if (!i._members?.length && i._Staff?.Id) {
				i._members = [
					{
						Id: i._Staff.Id,
						Code: i._Staff.Code,
						FullName: i._Staff.FullName,
						_avatar: i.Avatar,
						_mainOwner: true,
					},
				];
			}
		});

		const rows = this.items || [];
		this.showMembersColumn = rows.some((i) => (i._members || []).length > 0);
		this.showEndDateColumn = rows.some((i) => !!i.EndDate);
		this.showDurationColumn = rows.some((i) => i.Duration !== null && i.Duration !== undefined && i.Duration !== '');

		this.itemsState = [];
		const selectedId = this.page?.id;
		const treeRoot = selectedId ? { Id: selectedId } : null;
		lib.buildFlatTree(rows, this.itemsState, this.isAllRowOpened, treeRoot).then((resp: any) => {
			this.itemsState = resp;
		});
		super.loadedData(event);
	}

	resolveStatusBadgeColor(code: string, statusText: string, rawColor: string): string {
		const mapped = this.statusBadgeColorMap[code] || this.statusBadgeColorMap[statusText];
		if (mapped) {
			return mapped;
		}
		if (!rawColor || rawColor === 'dark' || rawColor === 'light' || rawColor === 'medium') {
			return 'warning';
		}
		return rawColor;
	}

	membersColumnClass() {
		return this.showMembersColumn ? 'col-members' : 'col-members pm-col-hidden';
	}

	onMemberAvatarError(event: Event) {
		const img = event?.target as HTMLImageElement;
		if (img) {
			img.src = 'assets/avartar-empty.jpg';
		}
	}

	endDateColumnClass() {
		return this.showEndDateColumn ? 'col-date' : 'col-date pm-col-hidden';
	}

	durationColumnClass() {
		return this.showDurationColumn ? 'col-number bold' : 'col-number bold pm-col-hidden';
	}

	@Output() loadMoreDataList = new EventEmitter();
	loadMoreData(event: any) {
		this.loadMoreDataList.emit(event);
	}

	toggleRowAll() {
		this.isAllRowOpened = !this.isAllRowOpened;
		this.itemsState.forEach((i) => {
			i.showdetail = !this.isAllRowOpened;
			this.toggleRow(this.itemsState, i, true);
		});
	}

	@Output() openTask = new EventEmitter();
	onOpenTask(task) {
		this.openTask.emit(task);
	}
}
