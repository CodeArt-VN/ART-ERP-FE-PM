import { Component, EventEmitter, Input, Output, SimpleChanges, ViewEncapsulation } from '@angular/core';
import { NavController, ModalController, AlertController, LoadingController, PopoverController } from '@ionic/angular';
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
	loadingParentIds = new Set<number>();
	childrenByParent = new Map<any, any[]>();

	constructor(
		public pageProvider: PM_TaskProvider,
		public branchProvider: BRA_BranchProvider,
		public modalController: ModalController,
		public popoverCtrl: PopoverController,
		public alertCtrl: AlertController,
		public loadingController: LoadingController,
		public env: EnvService,
		public navCtrl: NavController,
		public location: Location,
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
		const itemById = new Map((this.items || []).map((item) => [item.Id, item]));
		this.childrenByParent = new Map<any, any[]>();
		(this.items || []).forEach((item) => {
			const parentId = item.IDParent ?? null;
			const children = this.childrenByParent.get(parentId) || [];
			children.push(item);
			this.childrenByParent.set(parentId, children);
		});

		this.items.forEach((i) => {
			i.Avatar = i._Staff?.Code ? environment.staffAvatarsServer + i._Staff?.Code + '.jpg' : 'assets/avartar-empty.jpg';
			i.Email = i._Staff?.Email ? i._Staff?.Email.replace(environment.loginEmail, '') : '';
			i.StatusText = lib.getAttrib(i.Status, this.statusList, 'Name', '--', 'Code');
			i.StatusColor = lib.getAttrib(i.Status, this.statusList, 'Color', 'dark', 'Code');
			i.TypeText = lib.getAttrib(i.Type, this.typeList, 'Name', '--', 'Code');
			i.TypeIcon = lib.getAttrib(i.Type, this.typeList, 'Icon', 'flash', 'Code');
			i.HasChild = i._HasChild || i.HasChild || this.childrenByParent.has(i.Id);
			i._ListChildrenLoaded = i._ListChildrenLoaded || this.childrenByParent.has(i.Id);
		});
		this.itemsState = [];
		this.buildFlatTree(this.items, this.itemsState, this.isAllRowOpened).then((resp: any) => {
			resp.forEach((i) => {
				const source = itemById.get(i.Id) as any;
				i.HasChild = source?._HasChild || i.HasChild || this.childrenByParent.has(i.Id);
				i._ListChildrenLoaded = source?._ListChildrenLoaded || this.childrenByParent.has(i.Id);
				if (typeof source?.showdetail == 'boolean') {
					i.showdetail = source.showdetail;
				}
				if (i._ListChildrenLoaded) this.loadingParentIds.delete(i.Id);
			});
			this.applyTreeVisibility(resp);
			this.itemsState = resp;
		});
		super.loadedData(event);
	}
	@Output() loadMoreDataList = new EventEmitter();
	@Output() loadChildrenList = new EventEmitter();
	loadMoreData(event: any){
		this.loadMoreDataList.emit(event);
	}
	
	toggleRowAll() {
		this.isAllRowOpened = !this.isAllRowOpened;
		this.itemsState.forEach((i) => {
			i.showdetail = this.isAllRowOpened;
			this.syncSourceRow(i);
		});
		this.applyTreeVisibility(this.itemsState);
		this.itemsState = [...this.itemsState];
	}

	@Output() openTask = new EventEmitter();
	onOpenTask(task) {
		this.openTask.emit(task);
	}

	syncSourceRow(row) {
		const source = (this.items || []).find((d) => d.Id == row?.Id);
		if (!source) return;

		source.showdetail = row.showdetail;
		source._ListChildrenLoaded = row._ListChildrenLoaded;
		source.HasChild = row.HasChild;
	}

	applyTreeVisibility(rows: any[]) {
		const rowById = new Map<any, any>((rows || []).map((row) => [row.Id, row]));
		(rows || []).forEach((row) => {
			const parent = rowById.get(row.IDParent);
			row.show = parent ? parent.show !== false && parent.showdetail === true : true;
		});
	}

	toggleTaskRow(row) {
		const hasLocalChildren = this.childrenByParent.has(row?.Id);
		if (hasLocalChildren) {
			row._ListChildrenLoaded = true;
			this.syncSourceRow(row);
		}

		if (row?.HasChild && !row?._ListChildrenLoaded && !this.loadingParentIds.has(row.Id)) {
			this.loadingParentIds.add(row.Id);
			this.loadChildrenList.emit({ parentId: row.Id });
			return;
		}

		this.toggleRow(this.itemsState, row, true);
		this.applyTreeVisibility(this.itemsState);
		this.itemsState = [...this.itemsState];
		this.syncSourceRow(row);
	}

}
