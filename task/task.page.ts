import { Component, Type, ViewEncapsulation } from '@angular/core';
import { NavController, ModalController, AlertController, LoadingController, PopoverController } from '@ionic/angular';
import { EnvService } from 'src/app/services/core/env.service';
import { PageBase } from 'src/app/page-base';
import {
	PM_SpaceProvider,
	PM_SpaceStatusProvider,
	PM_TaskLinkProvider,
	PM_TaskProvider,
	PM_ViewProvider,
	SYS_SchemaProvider,
	HRM_StaffProvider,
} from 'src/app/services/static/services.service';
import { Location } from '@angular/common';
import { TaskModalPage } from '../task-modal/task-modal.page';

import { environment } from 'src/environments/environment';
import { lib } from 'src/app/services/static/global-functions';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, Validators } from '@angular/forms';
import { AdvanceFilterModalComponent } from 'src/app/modals/advance-filter-modal/advance-filter-modal.component';

@Component({
	encapsulation: ViewEncapsulation.None,
	selector: 'app-task',
	templateUrl: 'task.page.html',
	styleUrls: ['task.page.scss'],
	standalone: false,
})
export class TaskPage extends PageBase {
	/*
Contructor:
- Init page provider
- Get space id
- Get task id
- Get active segment view
  naviagte: /task/:id/:space/:view


Preload data:
1. Load space list
2. Load folder/list task => build tree
3. Load type + priority

Load data:
Load task list from id or show empty message

Loaded data:
- Process task list + link
- Set current space
- Load status list from space Id
- Get views/ default view from space
- Call Segment change to default view


Select task:
- Load data from task id

Add/Update task:
- Show modal with task data

Segment change:
- Active segment view
- Change view component
- Pass data to active view component

*/

	// URL params
	space = { Id: null, Name: '', statusList: [], activeSpace: null, spaceList: [] };
	view = { activeView: { Name: '', Type: '', From: '', Sort: [] }, viewList: [] };

	typeList = [];
	spaceTreeList = []; // Header space stree data source
	selectedSpaceTask;

	listParent;
	linksData;

	taskList;

	editView; //form customize view
	statusGroupBy = []; //dataSource status

	viewConfig;
	groupByConfig;
	schemaOriginal;
	schemaFieldOrder: any = {};

	activeViewIndex;

	isSegmentActive: boolean = true;
	groupValue = [
		{
			Name: 'Shown',
			Fields: [],
		},
		{
			Name: 'Hidden',
			Fields: [],
		},
		{
			Name: 'Layout',
			Fields: [
				{ Code: 'IsStackFields', Name: 'Stack Fields', Enable: false },
				{ Code: 'IsEmptyFields', Name: 'Show Empty Fields', Enable: false },
				{ Code: 'IsCollapseEmptyColumns', Name: 'Collapse Empty Columns', Enable: false },
				{ Code: 'IsColorColumns', Name: 'Color Columns', Enable: false },
			],
		},
	];

	viewTypeDataSource = [
		{
			Code: 'List',
			Name: 'List',
		},
		{
			Code: 'Board',
			Name: 'Board',
		},
		{
			Code: 'Gantt',
			Name: 'Gantt',
		},
	];
	groupOrderDataSource = [
		{
			Code: 'asc',
			Name: 'Ascending',
		},
		{
			Code: 'desc',
			Name: 'Descending',
		},
	];
	boardGroupBy: any = {
		Horizontal: { Code: null, Sort: null },
		Vertical: { Code: null, Sort: null },
	};
	statusTypeOrder = ['Active', 'Done', 'Closed'];

	isViewCreated: boolean = false; // Track a view created
	lastViewType: string = null;
	isRevertingViewType: boolean = false;
	isViewTypeConfigCleared: boolean = false;
	showNameTask = false;
	ganttExpandDepthLoaded = false;

	toggleShowNameTask(event: any) {
		this.showNameTask = !!event?.detail?.checked;
	}

	constructor(
		public pageProvider: PM_TaskProvider,
		public spaceProvider: PM_SpaceProvider,
		public spaceStatusProvider: PM_SpaceStatusProvider,
		public viewProvider: PM_ViewProvider,
		public taskLinkService: PM_TaskLinkProvider,
		public schemaService: SYS_SchemaProvider,
		public staffProvider: HRM_StaffProvider,
		public navCtrl: NavController,
		public route: ActivatedRoute,
		public modalController: ModalController,
		public popoverCtrl: PopoverController,
		public alertCtrl: AlertController,
		public loadingController: LoadingController,
		public env: EnvService,
		public location: Location,
		router: Router,
		public formBuilder: FormBuilder
	) {
		super();

		// - Init page provider
		// - Get space id
		// - Get task id
		// - Get active segment view
		//   naviagte: /task/:id/:space/:view
		this.subscriptions.push(
			this.route.paramMap.subscribe((param) => {
				this.id = param.get('id') != 'null' ? parseInt(param.get('id')) : null;
				this.space.Id = param.get('space') != 'null' ? parseInt(param.get('space')) : null;
				this.view.activeView.Name = param.get('view') != 'null' ? param.get('view') : null;
				if (this.space.activeSpace) this.refresh();
			})
		);
	}

	preLoadData(event?: any): void {
		// - Load type + priority
		// - Load space list
		// - Load folder/list task => build tree

		this.pageConfig.pageTitle = '';

		this.env.getType('TaskType').then((value: any) => {
			this.typeList = value;
			this.typeList.unshift({ Code: 'Space', Name: 'Space', Icon: 'planet-outline', Color: 'primary' });

			let query: any = {
				AllParent: true,
				Type_in: '',
			};
			query.Type_in = JSON.stringify(this.typeList.map((e) => e.Code).filter((d) => d != 'Task' && d != 'Todo' && d != 'Milestone'));
			Promise.all([
				this.spaceProvider.read(),
				this.pageProvider.read(query),
				this.pageProvider.commonService.connect('GET', 'BI/Schema/GetSchemaByCode', { Code: 'PM_Task', Type: 'DBTable' }).toPromise(),
			]).then((values: any) => {
				this.space.spaceList = values[0].data;
				let taskList = values[1].data;
				let viewData = this.normalizeTaskSchemaFields(values[2]?.Fields || []);
				this.setSchemaFieldOrder(viewData);
				this.statusGroupBy = viewData;
				this.schemaOriginal = this.cloneGroupValue(this.groupValue);
				this.schemaOriginal.forEach((group) => {
					if (group.Name == 'Hidden') {
						group.Fields.push(...viewData.map((field) => ({ ...field })));
					}
				});

				for (let i = 0; i < this.space.spaceList.length; i++) {
					const space = this.space.spaceList[i];
					let taskRoots = values[1].data.filter((d) => d.IDParent == null && d.IDSpace == space.Id);
					let task = {
						Id: lib.generateCode(),
						Name: space.Name,
						IdParent: null,
						IDSpace: space.Id,
						Type: 'Space',
					};
					taskList.push(task);

					taskRoots.forEach((i) => {
						i.IDParent = task.Id;
					});
				}

				lib.buildFlatTree(taskList, []).then((result: any) => {
					this.spaceTreeList = result;
					this.spaceTreeList.forEach((i) => {
						i._Type = this.typeList.find((d) => d.Code == i.Type);
					});
				});

				super.preLoadData(event);
			});
		});
	}

	loadData(event = null) {
		//Load task list from id or show empty message

		this.query.AllChildren = true;
		if (this.space.Id) {
			this.pageConfig.ShowAdd = true;
			delete this.query.Id;
			delete this.query.IDSpace;
			delete this.query._AdvanceConfig;
			if (this.id) this.query.Id = this.id;
			if (this.space.Id) this.query.IDSpace = this.space.Id;

			super.loadData(event);
		} else {
			this.pageConfig.ShowAdd = false;

			this.loadedData(event);
		}
	}

	loadedData(event?: any, ignoredFromGroup?: boolean): void {
		// - Process task list + link
		// - Set current space
		// - Load status list from space Id
		// - Get views/ default view from space
		// - Call Segment change to default view

		this.id = this.id == 'null' ? null : this.id;
		let promises = [this.viewProvider.read({ IDProject: this.id })]; //
		if (this.items.length) {
			promises.push(
				this.taskLinkService.read({
					Source: JSON.stringify(this.items.map((d) => d.Id)),
					Target: JSON.stringify(this.items.map((d) => d.Id)),
				})
			);
		}

		if (this.groupByConfig?.SpaceView) {
			promises.push(this.spaceProvider.read());
		}

		if (this.space.Id) {
			promises.push(this.spaceStatusProvider.read({ IDSpace: this.space.Id }));
		}

		Promise.all(promises)
			.then(async (values: any) => {
				if (values[0].data) {
					this.viewConfig = values[0].data[0];

					if (this.viewConfig) {
						this.viewConfig.ViewConfig = JSON.parse(values[0].data[0].ViewConfig);
					}
				}
				let indexPromises = 1;
				this.processMemberData();

				if (this.items.length) {
					this.linksData = values[indexPromises].data;
					indexPromises++;
				}

				if (this.groupByConfig?.SpaceView) {
					this.space.spaceList = values[indexPromises].data;
					indexPromises++;
				}

				if (this.space.Id) {
					this.space.activeSpace = this.space.spaceList.find((d) => d.Id == this.space.Id);
					if (this.space.activeSpace) {
						this.space.Name = this.space.activeSpace.Name;
						const viewConfig = JSON.parse(this.space.activeSpace.ViewConfig) || {};
						this.view.viewList = viewConfig.Views.filter((view) => view.Layout.View.IsActive).map((view) => ({
							Type: view.Layout.View.Type,
							Name: view.Layout.View.Name,
							From: 'Space',
							Sort: view.Sort,
						}));

						if (this.viewConfig) {
							let addViewConfig = this.viewConfig.ViewConfig.Views.map((item: any) => {
								return {
									Type: item.Layout.View.Type || '',
									Name: item.Layout.View.Name || '',
									From: 'View',
									Sort: item.Sort,
								};
							});

							this.view.viewList = [...this.view.viewList, ...addViewConfig];
						}
						let defaultView = this.view.viewList.find((d) => d.Default);
						if (!defaultView && this.view.viewList.length) defaultView = this.view.viewList[0];

						if (!this.view.activeView.Name) {
							if (defaultView) {
								this.view.activeView.Name = defaultView?.Name;
							} else {
								this.env.showMessage('No view found, please check space config', 'warning');
							}
						}

						//get status list in space
						this.space.statusList = this.sortSpaceStatus(values[indexPromises].data || []);

						// Check is 'view' or 'space'
						if (this.view.activeView.From == '') {
							this.view.activeView = this.view.viewList.find((d) => d.Name == this.view.activeView.Name);
							if (!this.view.activeView) {
								this.env.showMessage('View not found!', 'warning');
								this.pageConfig.showSpinner = false;
								return;
							}
						}
						if (this.viewConfig) {
							let activeView = this.viewConfig.ViewConfig.Views.find((d) => {
								return (
									d.Layout.View.Name == this.view.activeView.Name && d.Layout.View.Type == this.view.activeView.Type && d.Sort[0] == this.view.activeView.Sort[0]
								);
							});

							if (activeView) {
								let groupByInBoard: any = {
									IDProject: parseInt(this.id),
									ViewConfig: '',
									ActiveView: this.view.activeView,
								};
								groupByInBoard.ViewConfig = this.viewConfig.ViewConfig.Views;
								groupByInBoard.Id = this.viewConfig.Id;
								this.groupByConfig = groupByInBoard;
							} else {
								const jsonSpace = JSON.parse(this.space.activeSpace.ViewConfig) || {};

								let configSpace = jsonSpace.Views.map((item: any) => {
									const fields = item.Fields ?? [{ Code: '', Name: '', Icon: '', Color: '', Sort: '' }];
									const filter = Array.isArray(item?.Filter) ? item.Filter.filter((f) => f && Object.keys(f).length > 0) : [];
									return {
										Layout: {
											View: {
												Name: item.Layout.View.Name,
												Type: item.Layout.View.Type,
												Icon: '',
												Color: '',
												IsPinned: item.Layout.View.IsPinned || false,
												IsDefault: item.Layout.View.IsDefault || false,
												IsActive: item.Layout.View.IsActive || false,
											},
											Card: {
												IsStackFields: item?.Layout?.Card?.IsStackFields || false,
												IsEmptyFields: item?.Layout?.Card?.IsEmptyFields || false,
												IsCollapseEmptyColumns: item?.Layout?.Card?.IsCollapseEmptyColumns || false,
												IsColorColumns: item?.Layout?.Card?.IsColorColumns || false,
												Size: 'Medium',
											},
										},
										Fields: fields,
										GroupBy: {
											Group1: { Code: item?.GroupBy?.Group1?.Code || '', Sort: item?.GroupBy?.Group1?.Sort || '' },
											Group2: { Code: item?.GroupBy?.Group2?.Code || '', Sort: item?.GroupBy?.Group2?.Sort || '' },
										},
										Filter: filter,
										Sort: [item.Sort[0]],
									};
								});

								let groupBySpace: any = {
									Id: this.space.Id,
									IDProject: parseInt(this.id),
									SpaceView: this.view.activeView.Name,
									ViewConfig: configSpace,
									ActiveView: this.view.activeView,
								};
								this.groupByConfig = groupBySpace;
							}
						} else {
							const jsonSpace = JSON.parse(this.space.activeSpace.ViewConfig) || {};
							let configSpace = jsonSpace.Views.map((item: any) => {
								const fields = item.Fields ?? [{ Code: '', Name: '', Icon: '', Color: '', Sort: '' }];
								const filter = Array.isArray(item?.Filter) ? item.Filter.filter((f) => f && Object.keys(f).length > 0) : [];
								return {
									Layout: {
										View: {
											Name: item.Layout.View.Name,
											Type: item.Layout.View.Type,
											Icon: '',
											Color: '',
											IsPinned: item.Layout.View.IsPinned || false,
											IsDefault: item.Layout.View.IsDefault || false,
											IsActive: item.Layout.View.IsActive || false,
										},
										Card: {
											IsStackFields: item?.Layout?.Card?.IsStackFields || false,
											IsEmptyFields: item?.Layout?.Card?.IsEmptyFields || false,
											IsCollapseEmptyColumns: item?.Layout?.Card?.IsCollapseEmptyColumns || false,
											IsColorColumns: item?.Layout?.Card?.IsColorColumns || false,
											Size: 'Medium',
										},
									},
									Fields: fields,
									GroupBy: {
										Group1: { Code: item?.GroupBy?.Group1?.Code || '', Sort: item?.GroupBy?.Group1?.Sort || '' },
										Group2: { Code: item?.GroupBy?.Group2?.Code || '', Sort: item?.GroupBy?.Group2?.Sort || '' },
									},
									Filter: filter,
									Sort: [item.Sort[0]],
								};
							});

							let groupBySpace: any = {
								Id: this.space.Id,
								IDProject: parseInt(this.id),
								SpaceView: this.view.activeView.Name,
								ViewConfig: configSpace,
								ActiveView: this.view.activeView,
							};
							this.groupByConfig = groupBySpace;
						}
					} else {
						this.env.showMessage('Space not found!', 'warning');
					}
					const activeViewIndex = this.view.viewList.findIndex((d) => d.Name === this.view.activeView.Name);
					this.activeViewIndex = activeViewIndex;
				} else {
					this.view.viewList = [];
				}

				let selectedSpaceTask = this.spaceTreeList.find((d) => d.Id == this.id);
				if (!selectedSpaceTask) selectedSpaceTask = this.spaceTreeList.find((d) => d.IDSpace == this.space.Id);
				if (selectedSpaceTask != this.selectedSpaceTask) this.selectedSpaceTask = selectedSpaceTask;

				this.isSegmentActive = false;
				setTimeout(() => {
					this.isSegmentActive = true;
				}, 50);

				// Reload data with the active view filter config on first page load.
				let activeViewConfig;
				if (this.viewConfig) {
					activeViewConfig = this.viewConfig.ViewConfig.Views.find(
						(d) => d.Layout.View.Name == this.view.activeView.Name && d.Layout.View.Type == this.view.activeView.Type && d.Sort[0] == this.view.activeView.Sort[0]
					);
				}
				if (!activeViewConfig && this.space.activeSpace) {
					const spaceConfig = JSON.parse(this.space.activeSpace.ViewConfig);
					activeViewConfig = spaceConfig.Views.find(
						(d) => d.Layout.View.Name == this.view.activeView.Name && d.Layout.View.Type == this.view.activeView.Type && d.Sort[0] == this.view.activeView.Sort[0]
					);
				}
				const hasActiveViewFilter =
					activeViewConfig &&
					Array.isArray(activeViewConfig.Filter) &&
					activeViewConfig.Filter.length > 0 &&
					activeViewConfig.Filter[0] &&
					Object.keys(activeViewConfig.Filter[0]).length > 0;
				if ((hasActiveViewFilter || this.view.activeView?.Type == 'Gantt') && (this.space.Id || this.id)) {
					await this.loadDataCheckFilter();
				}
			})
			.finally(() => {
				super.loadedData(event, ignoredFromGroup);
			});
	}

	getAllChildrenHasOwner(item) {
		item._members = [];
		this.pushOwner(item, item._members, true);

		this.items
			.filter((i) => i.IDParent == item.Id)
			.forEach((child) => {
				this.getAllChildrenHasOwner(child);
				this.pushOwner(child, item._members);
			});
	}

	pushOwner(item, owners, mainOwner = false) {
		//check if owner not exist then push
		if (item._Staff?.Id && !owners.find((d) => d.Id == item._Staff.Id)) {
			owners.push({
				Id: item._Staff.Id,
				Code: item._Staff.Code,
				FullName: item._Staff.FullName,
				_avatar: environment.staffAvatarsServer + item._Staff.Code + '.jpg',
				_mainOwner: mainOwner,
			});
		}
	}

	processMemberData() {
		if (!this.typeList || this.typeList.length === 0) {
			setTimeout(() => this.processMemberData(), 100);
			return;
		}

		this.items.forEach((i) => {
			i._isRoot = i.IDParent == null || i.Id == this.id;
			i._Type = this.typeList.find((d) => d.Code == i.Type);

			if (i._isRoot) {
				this.getAllChildrenHasOwner(i);
			}
		});
	}

	async segmentChanged(event: any) {
		if (this.pageConfig.isShowFeature) {
			this.toggleFeature();
		}
		const selectedIdx = event.detail.value;
		if (event.detail.value != 'addView') {
			const selectedView = this.view.viewList[selectedIdx];
			if (!selectedView) return;
			this.activeViewIndex = selectedIdx;
			this.view.activeView = { ...selectedView };
			this.nav();
			// Set isViewCreated
			this.isViewCreated = true;
		} else {
			setTimeout(() => {
				this.view.activeView.Name = this.view.activeView.Name;
			}, 1);
			// Set isViewCreated
			this.isViewCreated = false;
		}

		this.isSegmentActive = false;

		if (this.viewConfig) {
			let activeView = this.viewConfig.ViewConfig.Views.find((d) => {
				return d.Layout.View.Name == this.view.activeView.Name && d.Layout.View.Type == this.view.activeView.Type && d.Sort[0] == this.view.activeView.Sort[0];
			});

			if (activeView) {
				let groupByInBoard: any = {
					IDProject: parseInt(this.id),
					ViewConfig: '',
					ActiveView: this.view.activeView,
				};
				groupByInBoard.ViewConfig = this.viewConfig.ViewConfig.Views;
				groupByInBoard.Id = this.viewConfig.Id;
				this.groupByConfig = groupByInBoard;
			} else {
				const jsonSpace = JSON.parse(this.space.activeSpace.ViewConfig) || {};
				let configSpace = jsonSpace.Views.map((item) => {
					const fields = item.Fields ?? [{ Code: '', Name: '', Icon: '', Color: '', Sort: '' }];
					const filter = Array.isArray(item?.Filter) ? item.Filter.filter((f) => f && Object.keys(f).length > 0) : [];
					return {
						Layout: {
							View: {
								Name: item.Layout.View.Name,
								Type: item.Layout.View.Type,
								Icon: '',
								Color: '',
								IsPinned: item.Layout.View.IsPinned || false,
								IsDefault: item.Layout.View.IsDefault || false,
								IsActive: item.Layout.View.IsActive || false,
							},
							Card: {
								IsStackFields: item?.Layout?.Card?.IsStackFields || false,
								IsEmptyFields: item?.Layout?.Card?.IsEmptyFields || false,
								IsCollapseEmptyColumns: item?.Layout?.Card?.IsCollapseEmptyColumns || false,
								IsColorColumns: item?.Layout?.Card?.IsColorColumns || false,
								Size: item?.Layout?.Card?.Size || 'Medium',
							},
						},
						Fields: fields,
						GroupBy: {
							Group1: { Code: item?.GroupBy?.Group1?.Code || '', Sort: item?.GroupBy?.Group1?.Sort || '' },
							Group2: { Code: item?.GroupBy?.Group2?.Code || '', Sort: item?.GroupBy?.Group2?.Sort || '' },
						},
						Filter: filter,
						Sort: [item.Sort[0]],
					};
				});
				let groupBySpace: any = {
					Id: this.space.Id,
					IDProject: parseInt(this.id),
					SpaceView: this.view.activeView.Name,
					ViewConfig: configSpace,
					ActiveView: this.view.activeView,
				};
				this.groupByConfig = groupBySpace;
			}
		} else {
			const jsonSpace = JSON.parse(this.space.activeSpace.ViewConfig) || {};
			let configSpace = jsonSpace.Views.map((item: any) => {
				const fields = item.Fields ?? [{ Code: '', Name: '', Icon: '', Color: '', Sort: '' }];
				const filter = Array.isArray(item?.Filter) ? item.Filter.filter((f) => f && Object.keys(f).length > 0) : [];
				return {
					Layout: {
						View: {
							Name: item.Layout.View.Name,
							Type: item.Layout.View.Type,
							Icon: '',
							Color: '',
							IsPinned: item.Layout.View.IsPinned || false,
							IsDefault: item.Layout.View.IsDefault || false,
							IsActive: item.Layout.View.IsActive || false,
						},
						Card: {
							IsStackFields: item?.Layout?.Card?.IsStackFields || false,
							IsEmptyFields: item?.Layout?.Card?.IsEmptyFields || false,
							IsCollapseEmptyColumns: item?.Layout?.Card?.IsCollapseEmptyColumns || false,
							IsColorColumns: item?.Layout?.Card?.IsColorColumns || false,
							Size: 'Medium',
						},
					},
					Fields: fields,
					GroupBy: {
						Group1: { Code: item?.GroupBy?.Group1?.Code || '', Sort: item?.GroupBy?.Group1?.Sort || '' },
						Group2: { Code: item?.GroupBy?.Group2?.Code || '', Sort: item?.GroupBy?.Group2?.Sort || '' },
					},
					Filter: filter,
					Sort: [item.Sort[0]],
				};
			});

			let groupBySpace: any = {
				Id: this.space.Id,
				IDProject: parseInt(this.id),
				SpaceView: this.view.activeView.Name,
				ViewConfig: configSpace,
				ActiveView: this.view.activeView,
			};
			this.groupByConfig = groupBySpace;
		}
		await this.loadDataCheckFilter();
		this.isSegmentActive = false;
		setTimeout(() => {
			this.isSegmentActive = true;
		}, 50);
	}

	customizeView(type) {
		this.pageConfig.isShowFeature = !this.pageConfig.isShowFeature;
		this.groupValue = this.cloneGroupValue(this.schemaOriginal);
		this.resetBoardGroupBy();
		this.lastViewType = null;
		this.isViewTypeConfigCleared = false;
		if (this.pageConfig.isShowFeature) {
			if (type == 'add') {
				// add
				// Clear Advanced Filter when creating a new view
				this.query._AdvanceConfig = {};
				this.isViewCreated = false;
				this.resetViewTypeConfig();
				const view = {
					Id: 0,
					_formGroup: this.buildViewForm('', ''),
				};
				this.editView = view;
				this.lastViewType = null;
			} else {
				// edit
				let view = this.viewConfig?.ViewConfig?.Views?.find((d) => {
					return d.Layout.View.Name == this.view.activeView.Name && d.Layout.View.Type == this.view.activeView.Type && d.Sort[0] == this.view.activeView.Sort[0];
				});
				if (view) {
					this.setBoardGroupByFromView(view);
					const customizeView = {
						Id: this.viewConfig.Id,
						_formGroup: this.buildViewForm(view.Layout.View.Name, view.Layout.View.Type),
					};
					const shownGroup = this.groupValue.find((g) => g.Name == 'Shown');
					const hiddenGroup = this.groupValue.find((g) => g.Name == 'Hidden');
					const layoutGroup = this.groupValue.find((g) => g.Name == 'Layout');
					const updateFields = (group) => {
						if (group && group.Fields.length > 0) {
							view.Fields.forEach((field) => {
								const viewField = this.normalizeTaskSchemaField(field);
								const existingField: any = group.Fields.find((f) => f.Code == viewField.Code);
								if (existingField) {
									//update Name, Icon, Color
									existingField.Color = viewField.Color;
									existingField.Icon = viewField.Icon;
									existingField.Name = viewField.Name;
									existingField.Enable = true;
									// Add to Shown
									if (!shownGroup.Fields.find((f) => f.Code == viewField.Code)) {
										shownGroup.Fields.push(existingField);
									}
									// Remove from Hidden
									hiddenGroup.Fields = hiddenGroup.Fields.filter((f) => f.Code !== viewField.Code);
								}
							});
							shownGroup.Fields = shownGroup.Fields.filter((field) => {
								const isInViewFields = view.Fields.some((viewField) => viewField.Code == field.Code);
								if (!isInViewFields) {
									field.Enable = false;
									hiddenGroup.Fields.push(field);
									return false; // Remove from shownGroup
								}
								return true; // Keep in shownGroup
							});
						}
					};
					const updateLayoutFields = (group) => {
						if (group && group.Fields.length > 0 && view.Layout && view.Layout.Card) {
							Object.keys(view.Layout.Card).forEach((cardKey) => {
								const layoutField = group.Fields.find((f) => f.Code == cardKey);
								if (layoutField) {
									// Enable or disable based on Layout.Card value
									layoutField.Enable = view.Layout.Card[cardKey];
								}
							});
						}
					};
					updateFields(shownGroup);
					updateFields(hiddenGroup);
					updateLayoutFields(layoutGroup);
					if (view.Fields.length == 0) {
						const groupValue = this.groupValue.map((group) => {
							if (group.Name == 'Hidden') {
								//Hidden
								const shownItems = this.groupValue.find((g) => g.Name == 'Shown')?.Fields || [];
								shownItems.forEach((item) => (item.Enable = false));
								return {
									...group,
									Fields: [...group.Fields, ...shownItems],
								};
							} else if (group.Name == 'Shown') {
								//Shown
								return {
									Name: 'Shown',
									Fields: [],
								};
							} else {
								// Layout
								return group;
							}
						});

						this.groupValue = groupValue;
					}
					this.editView = customizeView;
					this.lastViewType = view.Layout.View.Type || null;
				} else {
					let space = JSON.parse(this.space.activeSpace.ViewConfig);
					let value = space.Views.find((d) => d.Layout.View.Name == this.view.activeView.Name && d.Sort[0] == this.view.activeView.Sort[0]);
					if (!value) {
						this.env.showMessage('View not found!', 'warning');
						return;
					}
					this.setBoardGroupByFromView(value);
					if (value.Fields) {
						const customizeView = {
							Id: this.space.Id,
							_formGroup: this.buildViewForm(value.Layout.View.Name, value.Layout.View.Type),
						};

						const shownGroup = this.groupValue.find(g => g.Name === 'Shown');
						const hiddenGroup = this.groupValue.find(g => g.Name === 'Hidden');
						const layoutGroup = this.groupValue.find(g => g.Name === 'Layout');


						const allFields = [
							...(shownGroup.Fields || []),
							...(hiddenGroup.Fields || []),
						];
						const fieldMap = new Map<string, any>(allFields.map((f: any) => [f.Code, f]));

						// Reset 
						shownGroup.Fields = [];
						hiddenGroup.Fields = [];

						fieldMap.forEach((field: any, code) => {
							const matched = value.Fields.find(f => f.Code === code);

							if (matched) {
								const viewField = this.normalizeTaskSchemaField(matched);
								field.Name = viewField.Name;
								field.Icon = viewField.Icon;
								field.Color = viewField.Color;
								field.Enable = true;
								shownGroup.Fields.push(field);
							} else {
								field.Enable = false;
								hiddenGroup.Fields.push(field);
							}
						});

						value.Fields.forEach(f => {
							if (!fieldMap.has(f.Code)) {
								shownGroup.Fields.push({ ...this.normalizeTaskSchemaField(f), Enable: true });
							}
						});

						if (layoutGroup && layoutGroup.Fields.length > 0 && value.Layout?.Card) {
							Object.keys(value.Layout.Card).forEach(cardKey => {
								const layoutField = layoutGroup.Fields.find(f => f.Code === cardKey);
								if (layoutField) layoutField.Enable = !!value.Layout.Card[cardKey];
							});
						}

						if (value.Fields.length === 0) {
							hiddenGroup.Fields = [
								...hiddenGroup.Fields,
								...shownGroup.Fields.map(f => ({ ...f, Enable: false })),
							];
							shownGroup.Fields = [];
						}

						this.editView = customizeView;
						this.lastViewType = value.Layout.View.Type || null;
					}
					else {
						// case config
						const groupValue = this.groupValue.map((group) => {
							if (group.Name == 'Hidden') {
								//Hidden
								const shownItems = this.groupValue.find((g) => g.Name == 'Shown')?.Fields || [];
								shownItems.forEach((item) => (item.Enable = false));
								return {
									...group,
									Fields: [...group.Fields, ...shownItems],
								};
							} else if (group.Name == 'Shown') {
								//Shown
								return {
									Name: 'Shown',
									Fields: [],
								};
							} else {
								// Layout
								const layoutItems = group.Fields.map((item) => ({
									...item,
									Enable: false,
								}));
								return {
									...group,
									Fields: layoutItems,
								};
							}
						});

						this.groupValue = groupValue;

						const view = {
							Id: this.space.Id,
							_formGroup: this.buildViewForm(value.Layout.View.Name, value.Layout.View.Type),
						};
						this.editView = view;
						this.lastViewType = value.Layout.View.Type || null;
					}
				}
			}
			this.sortHiddenFields();
		}
	}

	hiddenAll() {
		const groupValue = this.groupValue.map((group) => {
			if (group.Name == 'Hidden') {
				//Hidden
				const shownItems = this.groupValue.find((g) => g.Name == 'Shown')?.Fields || [];
				shownItems.forEach((item) => (item.Enable = false));
				return {
					...group,
					Fields: this.sortFieldsBySchema([...group.Fields, ...shownItems]),
				};
			} else if (group.Name == 'Shown') {
				//Shown
				return {
					Name: 'Shown',
					Fields: [],
				};
			} else {
				// Layout
				return group;
			}
		});

		this.groupValue = groupValue;
	}

	cancelEditView() {
		this.pageConfig.isShowFeature = false;
		this.pageConfig.isSubActive = false;
		this.editView = null;
	}

	nav() {
		let newURL = '#/task/' + this.id + '/' + this.space.Id + '/' + this.view.activeView.Name;
		history.pushState({}, null, newURL);
	}

	selectSpaceTask(event) {
		// off toogle
		this.pageConfig.isShowFeature = false;
		if (this.selectedSpaceTask) {
			if (event.Type == 'Space') {
				this.space.Id = event.IDSpace;
				this.id = null;
			} else {
				this.id = event.Id;
				this.space.Id = event.IDSpace;
			}
			this.pageConfig.ShowAdd = true;
			this.nav();
			this.refresh();
		} else this.pageConfig.ShowAdd = false;
	}

	add() {
		this.openTaskModal();
	}

	onOpenTask(event) {
		let parent = this.items.find((d) => d.Id == event.IDParent);
		this.openTaskModal(event.Id, parent);
	}

	viewEnable(item: any) {
		if (!item) {
			return;
		}
		const layoutCode = ['IsStackFields', 'IsEmptyFields', 'IsCollapseEmptyColumns', 'IsColorColumns'];
		item.Enable = !item.Enable;
		if (layoutCode.includes(item.Code)) {
			return;
		}

		const group = item.Enable ? 'Shown' : 'Hidden';
		const targetGroup = this.groupValue.find((g) => g.Name == group);
		const currentGroup = this.groupValue.find((g) => g.Name == (item.Enable ? 'Hidden' : 'Shown'));

		//remove
		if (currentGroup) {
			const index = currentGroup.Fields.findIndex((g) => g.Code == item.Code);
			if (index !== -1) {
				currentGroup.Fields.splice(index, 1);
			}
		}
		//add
		if (targetGroup) {
			targetGroup.Fields.push(item);
			if (targetGroup.Name == 'Hidden') {
				targetGroup.Fields = this.sortFieldsBySchema(targetGroup.Fields);
			}
		}
	}

	doReorder(ev: any, fields: any[], nameGroup: string) {
		const reorderedFields = ev.detail.complete(fields);

		reorderedFields.forEach((item, index) => {
			item.Sort = index + 1;
			item.Group = nameGroup;
		});
		const groupUpdate = this.groupValue.find((g) => g.Name == 'Shown');
		if (groupUpdate) {
			groupUpdate.Fields = reorderedFields;
		}
	}

	buildViewForm(viewName: string, viewType: string) {
		const formGroup = this.formBuilder.group({
			ViewName: [viewName, Validators.required],
			ViewType: [viewType, Validators.required],
			Horizontal: [this.boardGroupBy.Horizontal.Code],
			HorizontalOrder: [this.boardGroupBy.Horizontal.Sort],
			Vertical: [this.boardGroupBy.Vertical.Code],
			VerticalOrder: [this.boardGroupBy.Vertical.Sort],
		});
		formGroup.controls.ViewType.valueChanges.subscribe((viewType) => this.confirmViewTypeChange(viewType));
		return formGroup;
	}

	resetViewTypeConfig() {
		const sourceGroups = this.cloneGroupValue(this.schemaOriginal || this.groupValue || []);
		this.groupValue = sourceGroups.map((group) => {
			const fields = (group.Fields || []).filter((f) => f.Code && f.Code.trim() !== '');
			if (group.Name == 'Hidden') {
				const shownGroup = sourceGroups.find((g) => g.Name === 'Shown');
				const shownItems = (shownGroup?.Fields || []).filter((f) => f.Code && f.Code.trim() !== '');
				const disabledHidden = fields.map((item) => ({ ...item, Enable: false }));
				const disabledShown = shownItems.map((item) => ({ ...item, Enable: false }));
				const merged = [...disabledHidden, ...disabledShown];
				const uniqueHidden = Array.from(new Map(merged.map((f) => [f.Code, f])).values());
				return {
					...group,
					Fields: this.sortFieldsBySchema(uniqueHidden),
				};
			}
			if (group.Name == 'Shown') {
				return {
					Name: 'Shown',
					Fields: [],
				};
			}
			return {
				...group,
				Fields: fields.map((item) => ({ ...item, Enable: false })),
			};
		});
	}

	normalizeTaskSchemaFields(fields: any[] = []) {
		return fields.map((field) => this.normalizeTaskSchemaField(field));
	}

	cloneGroupValue(groups: any[] = []) {
		return groups.map((group) => ({
			...group,
			Fields: (group.Fields || []).map((field) => ({ ...field })),
		}));
	}

	setSchemaFieldOrder(fields: any[] = []) {
		this.schemaFieldOrder = {};
		fields.forEach((field, index) => {
			if (field?.Code) {
				this.schemaFieldOrder[field.Code] = index;
			}
		});
	}

	normalizeTaskSchemaField(field: any) {
		if (field?.Code == 'IDOwner') {
			return {
				...field,
				Name: 'Owner',
				Icon: field.Icon || 'person-outline',
			};
		}
		return field;
	}

	getSchemaFieldSortIndex(code: string) {
		const index = this.schemaFieldOrder?.[code];
		return index === undefined ? Number.MAX_SAFE_INTEGER : index;
	}

	sortFieldsBySchema(fields: any[] = []) {
		const uniqueFields = Array.from(new Map(fields.map((field) => [field.Code, field])).values());
		return uniqueFields.sort((a: any, b: any) => {
			const sortCompare = this.getSchemaFieldSortIndex(a.Code) - this.getSchemaFieldSortIndex(b.Code);
			if (sortCompare) return sortCompare;
			return (a.Name || a.Code || '').localeCompare(b.Name || b.Code || '');
		});
	}

	sortHiddenFields() {
		const hiddenGroup = this.groupValue.find((group) => group.Name == 'Hidden');
		if (hiddenGroup) {
			hiddenGroup.Fields = this.sortFieldsBySchema(hiddenGroup.Fields);
		}
	}

	clearConfigByViewType() {
		this.query._AdvanceConfig = {};
		this.isViewTypeConfigCleared = true;
		this.resetBoardGroupBy();
		this.resetViewTypeConfig();
		this.editView?._formGroup?.patchValue(
			{
				Horizontal: null,
				HorizontalOrder: null,
				Vertical: null,
				VerticalOrder: null,
			},
			{ emitEvent: false }
		);
	}

	hasViewTypeConfigData(viewType: string) {
		const advanceConfig = this.query?._AdvanceConfig;
		const hasFilter = advanceConfig && Object.keys(advanceConfig).length > 0;
		if (hasFilter) {
			return true;
		}
		if (viewType != 'Board') {
			return false;
		}
		const formValue = this.editView?._formGroup?.value || {};
		const hasGroupBy = !!(formValue.Horizontal || formValue.HorizontalOrder || formValue.Vertical || formValue.VerticalOrder);
		const hasShownFields = (this.groupValue.find((g) => g.Name == 'Shown')?.Fields || []).some((field) => field.Enable);
		const hasLayoutConfig = (this.groupValue.find((g) => g.Name == 'Layout')?.Fields || []).some((field) => field.Enable);
		return hasGroupBy || hasShownFields || hasLayoutConfig;
	}

	async confirmViewTypeChange(viewType: string) {
		if (this.isRevertingViewType) {
			return;
		}
		if (!this.lastViewType) {
			this.lastViewType = viewType || null;
			return;
		}
		if (!viewType || viewType == this.lastViewType) {
			return;
		}

		const previousViewType = this.lastViewType;
		if (!this.hasViewTypeConfigData(previousViewType)) {
			this.clearConfigByViewType();
			this.lastViewType = viewType;
			return;
		}

		const alert = await this.alertCtrl.create({
			header: 'Change view type',
			message: 'All configs related to the previous view type will be cleared. Do you want to continue?',
			buttons: [
				{
					text: 'Cancel',
					role: 'cancel',
					handler: () => {
						this.isRevertingViewType = true;
						this.editView?._formGroup?.controls.ViewType.setValue(previousViewType, { emitEvent: false });
						this.isRevertingViewType = false;
					},
				},
				{
					text: 'Continue',
					handler: () => {
						this.clearConfigByViewType();
						this.lastViewType = viewType;
					},
				},
			],
		});
		await alert.present();
	}

	resetBoardGroupBy() {
		this.boardGroupBy = {
			Horizontal: { Code: null, Sort: null },
			Vertical: { Code: null, Sort: null },
		};
	}

	setBoardGroupByFromView(view: any) {
		this.boardGroupBy = {
			Horizontal: {
				Code: view?.GroupBy?.Group1?.Code || null,
				Sort: view?.GroupBy?.Group1?.Sort || null,
			},
			Vertical: {
				Code: view?.GroupBy?.Group2?.Code || null,
				Sort: view?.GroupBy?.Group2?.Sort || null,
			},
		};
	}

	onBoardGroupByChange() {
		if (this.editView?._formGroup?.valid) {
			this.syncBoardGroupByFromForm();
		}
	}

	syncBoardGroupByFromForm() {
		this.boardGroupBy = {
			Horizontal: {
				Code: this.editView?._formGroup?.value?.Horizontal || null,
				Sort: this.editView?._formGroup?.value?.HorizontalOrder || null,
			},
			Vertical: {
				Code: this.editView?._formGroup?.value?.Vertical || null,
				Sort: this.editView?._formGroup?.value?.VerticalOrder || null,
			},
		};
	}

	sortSpaceStatus(statusList: any[] = []) {
		return [...statusList].sort((a, b) => {
			const aTypeIndex = this.statusTypeOrder.indexOf(a.Type);
			const bTypeIndex = this.statusTypeOrder.indexOf(b.Type);
			const typeCompare = (aTypeIndex == -1 ? this.statusTypeOrder.length : aTypeIndex) - (bTypeIndex == -1 ? this.statusTypeOrder.length : bTypeIndex);
			if (typeCompare) return typeCompare;
			return (a.Sort || 0) - (b.Sort || 0);
		});
	}

	async setStaffIsFilter(task) {
		// Get active view
		let activeViewConfig;
		if (this.viewConfig) {
			activeViewConfig = this.viewConfig.ViewConfig.Views.find(
				(d) => d.Layout.View.Name === this.view.activeView.Name && d.Layout.View.Type === this.view.activeView.Type && d.Sort[0] === this.view.activeView.Sort[0]
			);
		}
		if (!activeViewConfig && this.space.activeSpace) {
			const spaceConfig = JSON.parse(this.space.activeSpace.ViewConfig);
			activeViewConfig = spaceConfig.Views.find(
				(d) => d.Layout.View.Name === this.view.activeView.Name && d.Layout.View.Type === this.view.activeView.Type && d.Sort[0] === this.view.activeView.Sort[0]
			);
		}

		// Check IDOwner filter in the active view
		if (activeViewConfig && activeViewConfig.Filter && activeViewConfig.Filter.length > 0) {
			const filter = activeViewConfig.Filter[0];
			if (filter && filter.Transform && filter.Transform.Filter && filter.Transform.Filter.Logicals) {
				const idOwnerFilter = filter.Transform.Filter.Logicals.find((logical) => logical.Dimension === 'IDOwner');
				if (idOwnerFilter && idOwnerFilter.Value) {
					try {
						const staffResult: any = await this.staffProvider.read({ Id: idOwnerFilter.Value });
						if (staffResult && staffResult.data && staffResult.data.length > 0) {
							task._Staff = staffResult.data[0];
						}
					} catch (error) {
						console.log('Error', error);
					}
				}
			}
		}
	}

	async openTaskModal(taskId = 0, parentTask = null) {
		const space = this.space;
		const selectedSpaceTask = this.selectedSpaceTask;
		let task = this.items.find((d) => d.Id == taskId);
		if (taskId == 0) task = { Id: 0 };
		if (!task) {
			this.env.showMessage('Task not found!', 'warning');
			return;
		}

		// Check if new task and isFilter
		if (taskId === 0) {
			await this.setStaffIsFilter(task);
		}

		const modal = await this.modalController.create({
			component: TaskModalPage,
			componentProps: {
				item: task,
				space: space,
				parentTask: parentTask ? parentTask : selectedSpaceTask.Type != 'Space' ? selectedSpaceTask : null,
			},
			cssClass: 'modal90',
		});

		await modal.present();
		const { data, role } = await modal.onWillDismiss();
		if (role == 'confirm') {
			//Process data
			this.ganttExpandDepthLoaded = false;
			this.loadDataCheckFilter();
		}
	}

	autoCalculateLink() {
		this.env.publishEvent({ Code: 'app:autoCalculateLink' });
	}

	async showFilterAdvanced() {
		let filterConfig: any = {};
		let activeViewConfig;
		const isNewView = !this.editView?.Id;
		if (!isNewView && !this.isViewTypeConfigCleared && this.viewConfig) {
			activeViewConfig = this.viewConfig.ViewConfig.Views.find(
				(d) => d.Layout.View.Name === this.view.activeView.Name && d.Layout.View.Type === this.view.activeView.Type && d.Sort[0] === this.view.activeView.Sort[0]
			);
		}
		if (!isNewView && !this.isViewTypeConfigCleared && !activeViewConfig && this.space.activeSpace) {
			const spaceConfig = JSON.parse(this.space.activeSpace.ViewConfig);
			activeViewConfig = spaceConfig.Views.find(
				(d) => d.Layout.View.Name === this.view.activeView.Name && d.Layout.View.Type === this.view.activeView.Type && d.Sort[0] === this.view.activeView.Sort[0]
			);
		}
		if (activeViewConfig && Array.isArray(activeViewConfig.Filter) && activeViewConfig.Filter.length > 0 && Object.keys(activeViewConfig.Filter[0]).length > 0) {
			filterConfig = activeViewConfig.Filter[0];
		}

		// Only create default filter config
		if (Object.keys(filterConfig).length === 0) {
			let start = new Date();
			start.setHours(0, 0, 0, 0);
			let end = new Date();
			end.setHours(23, 59, 59, 999);
			filterConfig = {
				Schema: { Type: 'DBTable', Code: 'PM_Task' },
				TimeFrame: {
					Dimension: 'StartDate',
					From: { Type: 'Absolute', IsPastDate: false, Period: 'Day', Amount: 0, Value: start.toISOString() },
					To: { Type: 'Absolute', IsPastDate: false, Period: 'Day', Amount: 0, Value: end.toISOString() },
				},
				CompareTo: { Type: 'Relative', IsPastDate: true, Period: 'Day', Amount: 0 },
				Interval: {},
				CompareBy: [],
				MeasureBy: [],
				Transform: {
					Filter: {
						Dimension: 'logical',
						Operator: 'AND',
						Value: null,
						Logicals: [
							{ Dimension: 'IDOwner', Operator: '=', Value: this.id },
							//{ Dimension: 'IDSpace', Operator: '=', Value: this.space.Id },
							{ Dimension: 'IsDeleted', Operator: '=', Value: false },
							{ Dimension: 'IsDisabled', Operator: '=', Value: false },
						],
					},
				},
			};
		}
		// Remove IDSpace from Logicals
		if (filterConfig?.Transform?.Filter?.Logicals) {
			filterConfig.Transform.Filter.Logicals = filterConfig.Transform.Filter.Logicals.filter((logical) => !(logical.Dimension === 'IDSpace'));
		}

		const modal = await this.modalController.create({
			component: AdvanceFilterModalComponent,
			cssClass: 'modal90',
			componentProps: {
				_AdvanceConfig: filterConfig,
				schemaType: 'DBTable',
				selectedSchema: this.schemaPage,
				confirmButtonText: 'Filter',
				renderGroup: { Filter: ['TimeFrame', 'Transform'] },
			},
		});
		await modal.present();
		const { data } = await modal.onWillDismiss();
		if (data && data.data) {
			if (data.isApplyFilter) {
				// add lại IDSpace vào query._AdvanceConfig
				let advanceConfig = JSON.parse(JSON.stringify(data.data));
				if (advanceConfig?.Transform?.Filter?.Logicals) {
					const existIDSpace = advanceConfig.Transform.Filter.Logicals.some((logical) => logical.Dimension === 'IDSpace');
					if (!existIDSpace) {
						advanceConfig.Transform.Filter.Logicals.push({
							Dimension: 'IDSpace',
							Operator: '=',
							Value: this.space.Id,
						});
					}
				}
				this.query._AdvanceConfig = advanceConfig;
				this.saveView(this.editView);
			}
		}
	}

	getActiveViewConfig() {
		let activeViewConfig;
		if (this.viewConfig) {
			activeViewConfig = this.viewConfig.ViewConfig.Views.find(
				(d) => d.Layout.View.Name === this.view.activeView.Name && d.Layout.View.Type === this.view.activeView.Type && d.Sort[0] === this.view.activeView.Sort[0]
			);
		}
		if (!activeViewConfig && this.space.activeSpace) {
			const spaceConfig = JSON.parse(this.space.activeSpace.ViewConfig);
			activeViewConfig = spaceConfig.Views.find(
				(d) => d.Layout.View.Name === this.view.activeView.Name && d.Layout.View.Type === this.view.activeView.Type && d.Sort[0] === this.view.activeView.Sort[0]
			);
		}
		return activeViewConfig;
	}

	hasViewFilter(activeViewConfig) {
		return (
			activeViewConfig &&
			Array.isArray(activeViewConfig.Filter) &&
			activeViewConfig.Filter.length > 0 &&
			activeViewConfig.Filter[0] &&
			Object.keys(activeViewConfig.Filter[0]).length > 0
		);
	}

	applyActiveViewFilter(query: any, activeViewConfig) {
		if (this.hasViewFilter(activeViewConfig)) {
			query._AdvanceConfig = activeViewConfig.Filter[0];
			this.query._AdvanceConfig = activeViewConfig.Filter[0];
		} else {
			delete query._AdvanceConfig;
			delete this.query._AdvanceConfig;
		}
		return query;
	}
	isEndOfGanttRootData = false;

	getGanttRootSkip() {
		if (!this.items) return 0;
		if (this.id) {
			return this.items.filter((d) => d.IDParent == this.id).length;
		}
		return this.items.filter((d) => d.IDParent == null).length;
	}

	buildGanttBranchQuery(event: any = null, activeViewConfig = null) {
		const parentId = event?.parentId ?? null;
		const isRootScroll = event?.isRootScroll;
		const expandAll = event?.expandAll;
		const expandDepth = event?.expandDepth;
		let query: any = {
			...this.query,
			GanttBranchLoading: true,
			Skip: isRootScroll ? this.getGanttRootSkip() : 0,
		};

		delete query.AllParent;
		delete query.AllChildren;
		delete query.IDParent;

		if (expandAll) {
			query.GanttExpandAll = true;
			delete query.Skip;
			delete query.Take;
		}
		if (expandDepth) {
			query.GanttExpandDepth = expandDepth;
			delete query.Skip;
			delete query.Take;
		}

		if (this.id && !isRootScroll) {
			query.GanttRootId = this.id;
		}

		if (isRootScroll && this.id) {
			query.GanttParentId = this.id;
			query.GanttRootPaging = true;
		} else if (parentId != null && !expandAll && !expandDepth) {
			query.GanttParentId = parentId;
			delete query.Skip;
			delete query.Take;
		}

		return this.applyActiveViewFilter(query, activeViewConfig || this.getActiveViewConfig());
	}

	reloadTaskLinks() {
		if (!this.items.length) {
			this.linksData = [];
			return Promise.resolve();
		}

		const taskIds = this.items.map((d) => d.Id);
		return this.taskLinkService
			.read({
				Source: JSON.stringify(taskIds),
				Target: JSON.stringify(taskIds),
			})
			.then((result: any) => {
				this.linksData = result?.data || [];
			});
	}

	getProviderData(result: any) {
		const data = Array.isArray(result) ? result : result?.data || [];
		const flattenData = (items: any[]): any[] => {
			return items.reduce((result, item) => {
				if (Array.isArray(item)) {
					result.push(...flattenData(item));
				} else if (item && item.Id != null) {
					result.push(item);
				}
				return result;
			}, []);
		};

		return Array.isArray(data) ? flattenData(data) : [];
	}

	loadGanttBranch(event: any = null) {
		if (this.submitAttempt) {
			return Promise.resolve();
		}
		if (!this.space.Id && !this.id) {
			return Promise.resolve();
		}

		const parentId = event?.parentId ?? null;
		const isRootScroll = event?.isRootScroll;
		const expandAll = event?.expandAll;
		const expandDepth = event?.expandDepth;
		if (parentId != null && !expandAll && !expandDepth && this.items?.some((d) => d.IDParent == parentId)) {
			const parentTask = this.items.find((d) => d.Id == parentId);
			if (parentTask) {
				parentTask._GanttChildrenLoaded = true;
				parentTask.IsOpen = true;
			}
			return Promise.resolve();
		}

		this.submitAttempt = true;
		if (isRootScroll && this.isEndOfGanttRootData) {
			this.submitAttempt = false;
			return Promise.resolve();
		}
		if (!isRootScroll && parentId == null) {
			this.isEndOfGanttRootData = false;
		}
		const query = this.buildGanttBranchQuery(event);

		return this.env
			.showLoading('Please wait for a few moments', this.pageProvider.read(query, this.pageConfig.forceLoadData))
			.then(async (result: any) => {
				const data = this.getProviderData(result);
				if (expandAll || expandDepth) {
					const loadedParentIds = new Set(data.filter((d) => d?.IDParent != null).map((d) => d.IDParent));
					this.items = data.map((d) => ({
						...d,
						_GanttChildrenLoaded: expandAll || loadedParentIds.has(d.Id),
						IsOpen: true,
					}));
					this.ganttExpandDepthLoaded = !!expandDepth;
					this.isEndOfGanttRootData = true;
				} else if (parentId != null) {
					const parentTask = this.items.find((d) => d.Id == parentId);
					if (parentTask) {
						parentTask._GanttChildrenLoaded = true;
						parentTask.IsOpen = true;
					}
					const exists = new Set(this.items.map((d) => d.Id));
					const newItems = data.filter((d) => !exists.has(d.Id));
					this.items = [...this.items, ...newItems];
				} else if (isRootScroll) {
					const exists = new Set(this.items.map((d) => d.Id));
					const newItems = data.filter((d) => !exists.has(d.Id));
					this.items = [...this.items, ...newItems];
					this.isEndOfGanttRootData = data.length < query.Take;
				} else {
					this.items = data;
					const rootTask = this.items.find((d) => d.Id == this.id);
					if (rootTask) {
						rootTask._GanttChildrenLoaded = true;
						rootTask.IsOpen = true;
					}
					this.isEndOfGanttRootData = data.length < query.Take;
				}
				this.processMemberData();
				await this.reloadTaskLinks();
				this.isViewCreated = true;
			})
			.catch((err) => {
				if (err.message != null) {
					this.env.showMessage(err.message, 'danger');
				} else {
					this.env.showMessage('Cannot extract data', 'danger');
				}
			})
			.finally(() => {
				this.submitAttempt = false;
			});
	}

	buildListBranchQuery(event: any = null, activeViewConfig = null) {
		const parentId = event?.parentId ?? null;
		const isRootScroll = event?.isRootScroll;
		let query: any = {
			...this.query,
			ListBranchLoading: true,
			ViewType: 'List',
			Skip: isRootScroll ? this.items.filter((d) => d.IDParent == (this.id || null)).length : 0,
			Take: 200,
		};

		delete query.AllParent;
		delete query.AllChildren;
		delete query.IDParent;

		if (this.id && !isRootScroll) {
			query.ListRootId = this.id;
		}

		if (isRootScroll && this.id) {
			query.ListParentId = this.id;
			query.ListRootPaging = true;
		} else if (parentId != null) {
			query.ListParentId = parentId;
			delete query.Skip;
			delete query.Take;
		}

		return this.applyActiveViewFilter(query, activeViewConfig || this.getActiveViewConfig());
	}

	loadListChildren(event: any = null) {
		return this.loadListBranch(event);
	}

	loadListBranch(event: any = null) {
		if (this.submitAttempt) {
			return Promise.resolve();
		}
		if (!this.space.Id && !this.id) {
			return Promise.resolve();
		}

		const parentId = event?.parentId ?? null;
		const isRootScroll = event?.isRootScroll;
		if (parentId != null && this.items?.some((d) => d.IDParent == parentId)) {
			const parentTask = this.items.find((d) => d.Id == parentId);
			if (parentTask) {
				parentTask._ListChildrenLoaded = true;
				parentTask.showdetail = true;
			}
			this.items = [...this.items];
			return Promise.resolve();
		}

		this.submitAttempt = true;
		const query = this.buildListBranchQuery(event);

		return this.env
			.showLoading('Please wait for a few moments', this.pageProvider.read(query, this.pageConfig.forceLoadData))
			.then((result: any) => {
				const data = this.getProviderData(result);
				if (parentId != null) {
					const parentTask = this.items.find((d) => d.Id == parentId);
					if (parentTask) {
						parentTask._ListChildrenLoaded = true;
						parentTask.showdetail = true;
					}
					const exists = new Set(this.items.map((d) => d.Id));
					const newItems = data.filter((d) => !exists.has(d.Id));
					this.items = [...this.items, ...newItems];
				} else if (isRootScroll) {
					const exists = new Set(this.items.map((d) => d.Id));
					const newItems = data.filter((d) => !exists.has(d.Id));
					this.items = [...this.items, ...newItems];
					this.pageConfig.isEndOfData = data.length < query.Take;
				} else {
					this.items = data;
					const rootTask = this.items.find((d) => d.Id == this.id);
					if (rootTask) {
						rootTask._ListChildrenLoaded = true;
						rootTask.showdetail = true;
					}
					this.pageConfig.isEndOfData = data.length < query.Take;
				}
				this.processMemberData();
				this.isViewCreated = true;
			})
			.catch((err) => {
				if (err.message != null) {
					this.env.showMessage(err.message, 'danger');
				} else {
					this.env.showMessage('Cannot extract data', 'danger');
				}
			})
			.finally(() => {
				this.submitAttempt = false;
				event?.target?.complete();
			});
	}

	submitAttempt = false;
	loadDataCheckFilter(isScrollLoad = false, event = null) {
		if (this.submitAttempt) {
			return Promise.resolve();
		}
		this.submitAttempt = true;
		this.pageConfig.showSpinner = false;
		if (this.view.activeView?.Type == 'Gantt') {
			this.submitAttempt = false;
			return this.loadGanttBranch();
		}
		if (this.view.activeView?.Type == 'List') {
			this.submitAttempt = false;
			return this.loadListBranch(isScrollLoad ? { isRootScroll: true, target: event?.target } : null);
		}
		// Check Filter của view đang active
		let activeViewConfig;
		if (this.viewConfig) {
			activeViewConfig = this.viewConfig.ViewConfig.Views.find(
				(d) => d.Layout.View.Name === this.view.activeView.Name && d.Layout.View.Type === this.view.activeView.Type && d.Sort[0] === this.view.activeView.Sort[0]
			);
		}
		if (!activeViewConfig && this.space.activeSpace) {
			const spaceConfig = JSON.parse(this.space.activeSpace.ViewConfig);
			activeViewConfig = spaceConfig.Views.find(
				(d) => d.Layout.View.Name === this.view.activeView.Name && d.Layout.View.Type === this.view.activeView.Type && d.Sort[0] === this.view.activeView.Sort[0]
			);
		}

		let isFilter =
			activeViewConfig &&
			Array.isArray(activeViewConfig.Filter) &&
			activeViewConfig.Filter.length > 0 &&
			activeViewConfig.Filter[0] &&
			Object.keys(activeViewConfig.Filter[0]).length > 0;

		let query = { ...this.query };
		query.ViewType = this.view.activeView?.Type;

		if (isScrollLoad) {
			query.Skip = this.items.length;
			query.Take = 200;
		} else {
			query.Skip = 0;
			query.Take = 200;
			this.pageConfig.isEndOfData = false; // reset khi load mới
		}

		if (isFilter) {
			query._AdvanceConfig = activeViewConfig.Filter[0];
			this.query._AdvanceConfig = activeViewConfig.Filter[0];
		} else {
			delete query._AdvanceConfig;
			delete this.query._AdvanceConfig;
		}
		if (this.pageProvider && !this.pageConfig.isEndOfData) {

			return this.env
				.showLoading('Please wait for a few moments', this.pageProvider.read(query, this.pageConfig.forceLoadData))
				.then((result: any) => {
					if (result.data.length == 0) {
						this.pageConfig.isEndOfData = true;
					}

					if (result.data.length > 0) {
						if (isScrollLoad) {
							let firstRow = result.data[0];
							//  block append trùng dữ liệu
							if (this.items.findIndex((d) => d.Id == firstRow.Id) == -1) {
								this.items = [...this.items, ...result.data];
							}
						} else {
							this.items = result.data;
						}
						this.processMemberData();
					} else {
						if (!isScrollLoad) {
							this.items = [];
						}
					}

					this.isViewCreated = true;
				})
				.catch((err) => {
					if (err.message != null) {
						this.env.showMessage(err.message, 'danger');
					} else {
						this.env.showMessage('Cannot extract data', 'danger');
					}
				})
				.finally(() => {
					this.submitAttempt = false;
					event?.target?.complete();
				});
		} else {
			this.isViewCreated = true;
			this.submitAttempt = false;
			return Promise.resolve();
		}
	}

	saveView(i) {
		//config template
		const adv = this.query?._AdvanceConfig;
		const filter = adv && Object.keys(adv).length ? [adv] : [];
		let config: any = {
			Layout: {
				View: { Name: '', Type: '', Icon: '', Color: '', IsPinned: false, IsDefault: false, IsActive: false },
				Card: {
					IsStackFields: false,
					IsEmptyFields: false,
					IsCollapseEmptyColumns: false,
					IsColorColumns: false,
					Size: 'Medium',
				}, // size set width card
			},
			//Fields: [{ Code: '', Name: '', Icon: '', Color: '', Sort: '' }], // Fields enable
			Fields: [], // Fields enable
			GroupBy: { Group1: { Code: '', Sort: '' }, Group2: null },
			Filter: filter,
			Sort: [],
		};
		if (!i._formGroup.valid) {
			this.env.showMessage('Please recheck information highlighted in red above', 'warning');
		} else {
			this.syncBoardGroupByFromForm();
			config.Layout.View.Name = i._formGroup.value.ViewName;
			config.Layout.View.Type = i._formGroup.value.ViewType;
			config.Layout.View.IsActive = true;
			config.Sort = this.view.activeView.Sort;
			if (i._formGroup.value.ViewType == 'Board') {
				config.GroupBy = {
					Group1: { Code: this.boardGroupBy.Horizontal.Code || '', Sort: this.boardGroupBy.Horizontal.Sort || '' },
					Group2: this.boardGroupBy.Vertical.Code ? { Code: this.boardGroupBy.Vertical.Code, Sort: this.boardGroupBy.Vertical.Sort || '' } : null,
				};
				config.Fields = this.groupValue
					.find((g) => g.Name == 'Shown')
					.Fields.map((field: any) => ({
						Code: field.Code || '',
						Name: field.Name || '',
						Icon: field.Icon || '',
						Color: field.Color || '',
						Sort: field.Sort || '',
					}));
				const layoutGroup = this.groupValue.find((g) => g.Name == 'Layout').Fields;
				layoutGroup.forEach((field: any) => {
					if (field.Enable) {
						switch (field.Code) {
							case 'IsStackFields':
								config.Layout.Card.IsStackFields = true;
								break;
							case 'IsEmptyFields':
								config.Layout.Card.IsEmptyFields = true;
								break;
							case 'IsCollapseEmptyColumns':
								config.Layout.Card.IsCollapseEmptyColumns = true;
								break;
							case 'IsColorColumns':
								config.Layout.Card.IsColorColumns = true;
								break;
						}
					}
				});
			}

			if (this.submitAttempt == false) {
				this.submitAttempt = true;
				let submitItem: any = {
					Id: i.Id,
				};

				let isView = this.viewConfig?.ViewConfig?.Views?.find((d) => {
					return d.Layout.View.Name == this.view.activeView.Name && d.Layout.View.Type == this.view.activeView.Type && d.Sort[0] == this.view.activeView.Sort[0];
				});

				if (isView || (isView && this.id)) {
					if (!submitItem.Id) {
						submitItem.Id = this.viewConfig.Id;
						const existViews = this.viewConfig?.ViewConfig?.Views || [];
						let newSortPosition = existViews.length > 0 ? Math.max(...existViews.map((view) => view.Sort?.[0] || 0)) + 1 : 1;
						config.Sort = [newSortPosition];
						submitItem.ViewConfig = JSON.stringify({
							Views: [...existViews, config],
						});
					} else {
						const existViews = this.viewConfig?.ViewConfig?.Views || [];
						const updatedViews = existViews.map((view) => {
							if (view.Sort[0] == config.Sort[0]) {
								const updatedView = {
									...view,
									...config,
									GroupBy: config.GroupBy,
									Sort: view.Sort,
								};
								return updatedView;
							}
							return view;
						});

						submitItem.ViewConfig = JSON.stringify({ Views: updatedViews });
					}
					submitItem.IDProject = this.id;
					this.viewProvider
						.save(submitItem)
						.then((result: any) => {
							this.editView.Id = result.Id;
							if (result?.ViewConfig) {
								this.viewConfig = {
									...(this.viewConfig || {}),
									Id: result.Id,
									ViewConfig: JSON.parse(result.ViewConfig),
								};
							} else {
								this.viewConfig = {
									...(this.viewConfig || {}),
									Id: result.Id,
									ViewConfig: JSON.parse(submitItem.ViewConfig),
								};
							}
							this.upsertViewList(config, 'View');
							this.env.showMessage('View saved', 'success');
							this.submitAttempt = false;
							this.isViewCreated = true;
							this.lastViewType = config.Layout.View.Type || null;
							this.isViewTypeConfigCleared = false;
							this.editView._formGroup.markAsPristine();
							this.navToNewView(config.Layout.View.Name, config.Layout.View.Type, config.Sort[0]);
						})
						.catch((err) => {
							this.env.showMessage('Cannot save, please try again', 'danger');
							this.submitAttempt = false;
						});
				} else {
					let submitItemSpace: any = {
						Id: this.space.Id,
					};

					let spaceValue = JSON.parse(this.space.activeSpace.ViewConfig);

					if (!submitItem.Id) {
						const existSpaces = spaceValue.Views || [];

						let newSortPosition = existSpaces.length > 0 ? Math.max(...existSpaces.map((view) => view.Sort?.[0] || 0)) + 1 : 1;
						config.Sort = [newSortPosition];
						submitItemSpace.ViewConfig = JSON.stringify({
							Views: [...spaceValue.Views, config],
						});
					} else {
						const existSpaces = spaceValue.Views || [];
						const updatedSpaces = existSpaces.map((space) => {
							//if (space.Layout.View.Type == config.Layout.View.Type && space.Sort[0] == config.Sort[0]) {
							if (space.Sort[0] == config.Sort[0]) {
								return {
									...space,
									...config,
									GroupBy: config.GroupBy,
									Sort: space.Sort,
								};
							}
							return space;
						});

						submitItemSpace.ViewConfig = JSON.stringify({ Views: updatedSpaces });
					}
					this.spaceProvider
						.save(submitItemSpace)
						.then((result: any) => {
							this.editView.Id = result.Id;

							if (!submitItem.Id) {
								this.space.activeSpace.ViewConfig = submitItemSpace.ViewConfig;
							} else {
								let configResult = JSON.parse(result.ViewConfig);
								spaceValue.Views = configResult.Views;
								this.space.activeSpace.ViewConfig = JSON.stringify(spaceValue);
							}

							this.upsertViewList(config, 'Space');
							this.env.showMessage('View saved', 'success');
							this.submitAttempt = false;
							this.isViewCreated = true;
							this.lastViewType = config.Layout.View.Type || null;
							this.isViewTypeConfigCleared = false;
							this.editView._formGroup.markAsPristine();
							this.navToNewView(config.Layout.View.Name, config.Layout.View.Type, config.Sort[0]);
						})
						.catch((err) => {
							this.env.showMessage('Cannot save, please try again', 'danger');
							this.submitAttempt = false;
						});
				}
			}
		}
	}

	upsertViewList(config: any, from: string) {
		const nextView = {
			Type: config.Layout.View.Type,
			Name: config.Layout.View.Name,
			From: from,
			Sort: config.Sort,
		};
		const index = this.view.viewList.findIndex((view) => view.Sort?.[0] === config.Sort?.[0] && view.From == from);
		if (index == -1) {
			this.view.viewList = [...this.view.viewList, nextView];
			this.activeViewIndex = this.view.viewList.length - 1;
		} else {
			this.view.viewList[index] = nextView;
			this.view.viewList = [...this.view.viewList];
			this.activeViewIndex = index;
		}
		this.view.activeView = { ...nextView };
		this.isSegmentActive = false;
		setTimeout(() => {
			this.isSegmentActive = true;
		}, 50);
	}

	navToNewView(viewName: string, viewType: string, sortValue: number) {
		if (this.view.viewList && this.view.viewList.length > 0) {
			const newViewIndex = this.view.viewList.findIndex((view) => view.Sort[0] === sortValue);
			if (newViewIndex != -1) {
				this.activeViewIndex = newViewIndex;
				this.view.activeView = { ...this.view.viewList[newViewIndex] };
				this.nav();
			}
			if (newViewIndex == -1) {
				this.view.activeView = { Name: viewName, Type: viewType, From: '', Sort: [sortValue] };
				this.nav();
				
			}else {
				
			if (this.viewConfig) {
				let activeView = this.viewConfig.ViewConfig.Views.find((d) => {
					return d.Layout.View.Name == this.view.activeView.Name && d.Layout.View.Type == this.view.activeView.Type && d.Sort[0] == this.view.activeView.Sort[0];
				});

				if (activeView) {
					let groupByInBoard: any = {
						IDProject: parseInt(this.id),
						ViewConfig: '',
						ActiveView: this.view.activeView,
					};
					groupByInBoard.ViewConfig = this.viewConfig.ViewConfig.Views;
					groupByInBoard.Id = this.viewConfig.Id;
					this.groupByConfig = groupByInBoard;
				} else {
					const jsonSpace = JSON.parse(this.space.activeSpace.ViewConfig) || {};
					let configSpace = jsonSpace.Views.map((item) => {
						const fields = item.Fields ?? [{ Code: '', Name: '', Icon: '', Color: '', Sort: '' }];
						const filter = Array.isArray(item?.Filter) ? item.Filter.filter((f) => f && Object.keys(f).length > 0) : [];
						return {
							Layout: {
								View: {
									Name: item.Layout.View.Name,
									Type: item.Layout.View.Type,
									Icon: '',
									Color: '',
									IsPinned: item.Layout.View.IsPinned || false,
									IsDefault: item.Layout.View.IsDefault || false,
									IsActive: item.Layout.View.IsActive || false,
								},
								Card: {
									IsStackFields: item?.Layout?.Card?.IsStackFields || false,
									IsEmptyFields: item?.Layout?.Card?.IsEmptyFields || false,
									IsCollapseEmptyColumns: item?.Layout?.Card?.IsCollapseEmptyColumns || false,
									IsColorColumns: item?.Layout?.Card?.IsColorColumns || false,
									Size: item?.Layout?.Card?.Size || 'Medium',
								},
							},
							Fields: fields,
							GroupBy: {
								Group1: { Code: item?.GroupBy?.Group1?.Code || '', Sort: item?.GroupBy?.Group1?.Sort || '' },
								Group2: { Code: item?.GroupBy?.Group2?.Code || '', Sort: item?.GroupBy?.Group2?.Sort || '' },
							},
							Filter: filter,
							Sort: [item.Sort[0]],
						};
					});
					let groupBySpace: any = {
						Id: this.space.Id,
						IDProject: parseInt(this.id),
						SpaceView: this.view.activeView.Name,
						ViewConfig: configSpace,
						ActiveView: this.view.activeView,
					};
					this.groupByConfig = groupBySpace;
				}
			} else {
				const jsonSpace = JSON.parse(this.space.activeSpace.ViewConfig) || {};
				let configSpace = jsonSpace.Views.map((item: any) => {
					const fields = item.Fields ?? [{ Code: '', Name: '', Icon: '', Color: '', Sort: '' }];
					const filter = Array.isArray(item?.Filter) ? item.Filter.filter((f) => f && Object.keys(f).length > 0) : [];
					return {
						Layout: {
							View: {
								Name: item.Layout.View.Name,
								Type: item.Layout.View.Type,
								Icon: '',
								Color: '',
								IsPinned: item.Layout.View.IsPinned || false,
								IsDefault: item.Layout.View.IsDefault || false,
								IsActive: item.Layout.View.IsActive || false,
							},
							Card: {
								IsStackFields: item?.Layout?.Card?.IsStackFields || false,
								IsEmptyFields: item?.Layout?.Card?.IsEmptyFields || false,
								IsCollapseEmptyColumns: item?.Layout?.Card?.IsCollapseEmptyColumns || false,
								IsColorColumns: item?.Layout?.Card?.IsColorColumns || false,
								Size: 'Medium',
							},
						},
						Fields: fields,
						GroupBy: {
							Group1: { Code: item?.GroupBy?.Group1?.Code || '', Sort: item?.GroupBy?.Group1?.Sort || '' },
							Group2: { Code: item?.GroupBy?.Group2?.Code || '', Sort: item?.GroupBy?.Group2?.Sort || '' },
						},
						Filter: filter,
						Sort: [item.Sort[0]],
					};
				});

				let groupBySpace: any = {
					Id: this.space.Id,
					IDProject: parseInt(this.id),
					SpaceView: this.view.activeView.Name,
					ViewConfig: configSpace,
					ActiveView: this.view.activeView,
				};
				this.groupByConfig = groupBySpace;
			}
			this.loadDataCheckFilter();
			}

		}
	}
}
