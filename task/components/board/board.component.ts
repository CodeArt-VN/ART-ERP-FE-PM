import { Component, EventEmitter, Input, OnInit, Output, SecurityContext, ViewChild, ViewEncapsulation, ChangeDetectionStrategy } from '@angular/core';
import { NavController, ModalController, AlertController, LoadingController, PopoverController } from '@ionic/angular/lazy';
import { EnvService } from 'src/app/services/core/env.service';
import { BRA_BranchProvider, PM_SpaceProvider, PM_TaskLinkProvider, PM_TaskProvider, PM_ViewProvider } from 'src/app/services/static/services.service';
import { Location } from '@angular/common';
import { DynamicScriptLoaderService } from 'src/app/services/custom/custom.service';
import { DomSanitizer } from '@angular/platform-browser';

declare var kanban: any;
@Component({
	encapsulation: ViewEncapsulation.None,
	selector: 'app-board',
	templateUrl: 'board.component.html',
	styleUrls: ['board.component.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class BoardComponent implements OnInit {
	@ViewChild('groupPopover') groupPopover;

	group1Selected;
	group2Selected;
	group1Order;
	group2Order;

	submitAttempt = false;
	board;
	reloadKanbanTimer;
	collapsedColumns: any = {};
	collapsedRows: any = {};

	dataSources: any = {};
	statusTypeOrder = ['Active', 'Done', 'Closed'];

	groupBy = {
		level1: {
			property: 'Status',
			order: [
				{
					Code: 'desc',
					Name: 'Descending',
				},
				{
					Code: 'asc',
					Name: 'Ascending',
				},
			],
			list: [],
		},
		level2: {
			property: 'Priority',
			order: [
				{
					Code: 'desc',
					Name: 'Descending',
				},
				{
					Code: 'asc',
					Name: 'Ascending',
				},
			],
			list: [],
		},
	};

	//lib
	kanbanSource = {
		source: [
			{ url: 'assets/kanban/kanbanmin.css', type: 'css' },
			{ url: 'assets/kanban/kanbanmin.js', type: 'js' },
		],
	};

	items: any = [];
	@Input() set _items(val: any) {
		this.items = val?.filter((task: any) => task.Type === 'Task' || task.Type === 'Todo') || [];
		this.queueLoadKanban();
	}
	showOnlyTaskName = false;
	@Input() set showNameTask(val: boolean) {
		this.showOnlyTaskName = !!val;
		this.queueLoadKanban();
	}
	@Input() groupByConfig: any;
	@Input() statusList: any;
	@Input() viewList: any;
	@Input() listParent: any[] = [];
	constructor(
		public pageProvider: PM_TaskProvider,
		public taskLinkService: PM_TaskLinkProvider,
		public viewProvider: PM_ViewProvider,
		public spaceProvider: PM_SpaceProvider,
		public branchProvider: BRA_BranchProvider,
		public modalController: ModalController,
		public popoverCtrl: PopoverController,
		public alertCtrl: AlertController,
		public loadingController: LoadingController,
		public env: EnvService,
		public navCtrl: NavController,
		public location: Location,
		public dynamicScriptLoaderService: DynamicScriptLoaderService,
		private sanitizer: DomSanitizer
	) {}

	getTaskFieldValue(task: any, field: any) {
		if (field?.Code == 'IDOwner') {
			return task?._Staff?.FullName || '';
		}
		if (field?.Code == 'Priority') {
			const priorityCode = task?.[field?.Name] ?? task?.[field?.Code];
			return this.dataSources.Priority?.find((priority: any) => String(priority.Code) == String(priorityCode))?.Name || '';
		}
		const value = task?.[field?.Name] || task?.[field?.Code] || '';
		return this.isDateTimeField(field?.Code) ? this.formatDateTime(value) : value;
	}

	isDateTimeField(fieldCode: string) {
		return ['StartDate', 'EndDate', 'StartDatePlan', 'EndDatePlan', 'Deadline', 'PredictedClosingDate', 'CreatedDate', 'ModifiedDate'].includes(fieldCode);
	}

	formatDateTime(value: any) {
		if (!value) {
			return '';
		}
		const date = new Date(value);
		if (isNaN(date.getTime())) {
			return value;
		}
		const day = String(date.getDate()).padStart(2, '0');
		const month = String(date.getMonth() + 1).padStart(2, '0');
		const year = date.getFullYear();
		const hour = String(date.getHours()).padStart(2, '0');
		const minute = String(date.getMinutes()).padStart(2, '0');
		return `${day}/${month}/${year} ${hour}:${minute}`;
	}

	escapeHtml(value: any) {
		return String(value ?? '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#39;');
	}

	stripHtml(value: any) {
		if (value === null || value === undefined) {
			return '';
		}
		const element = document.createElement('div');
		element.innerHTML = String(value);
		return element.textContent || element.innerText || '';
	}

	sanitizeHtml(value: any) {
		if (!value) {
			return '';
		}
		return this.sanitizer.sanitize(SecurityContext.HTML, String(value)) || '';
	}

	ngOnInit(): void {
		this.groupBy.level1.list = this.viewList;
		this.groupBy.level2.list = this.viewList;
	}

	ngAfterViewInit() {
		this.loadKanbanLibrary();
	}

	isGroupPopoverOpen = false;
	presentGroupPopover(e: Event) {
		this.groupPopover.event = e;
		this.isGroupPopoverOpen = true;
	}

	queueLoadKanban() {
		if (!this.board) {
			return;
		}
		if (this.reloadKanbanTimer) {
			clearTimeout(this.reloadKanbanTimer);
		}
		this.reloadKanbanTimer = setTimeout(() => {
			this.loadKanban();
		}, 0);
	}

	captureCollapsedState() {
		if (!this.board?.serialize) {
			return;
		}
		const state = this.board.serialize();
		(state?.columns || []).forEach((column: any) => {
			this.collapsedColumns[String(column.id)] = !!column.collapsed;
		});
		(state?.rows || []).forEach((row: any) => {
			this.collapsedRows[String(row.id)] = !!row.collapsed;
		});
	}

	applyCollapsedState(columns: any[] = [], rows: any[] = []) {
		columns.forEach((column: any) => {
			const key = String(column.id);
			if (Object.prototype.hasOwnProperty.call(this.collapsedColumns, key)) {
				column.collapsed = this.collapsedColumns[key];
			}
		});
		rows.forEach((row: any) => {
			const key = String(row.id);
			if (Object.prototype.hasOwnProperty.call(this.collapsedRows, key)) {
				row.collapsed = this.collapsedRows[key];
			}
		});
	}

	loadKanbanLibrary() {
		Promise.all([this.env.getType('TaskPriority'), this.env.getType('TaskType')]).then((values: any) => {
			let priorityData = values[0];
			priorityData.forEach((i) => {
				i.Code = parseInt(i.Code);
			});
			this.dataSources.Priority = priorityData;
			this.dataSources.Type = values[1];
			this.dataSources.Status = this.sortSpaceStatus(this.statusList || []);

			if (typeof kanban !== 'undefined') {
				setTimeout(() => {
					this.initKanban();
				}, 100);
			} else {
				this.dynamicScriptLoaderService
					.loadResources(this.kanbanSource.source)
					.then(() => {
						setTimeout(() => {
							this.initKanban();
						}, 100);
					})
					.catch((error) => console.error('Error loading script', error));
			}
		});
	}

	initKanban() {
		let allUsersSet = new Map<number, any>();
		this.items.forEach((item: any) => {
			if (Array.isArray(item._members)) {
				item._members.forEach((user: any) => {
					if (!allUsersSet.has(user.Id)) {
						allUsersSet.set(user.Id, {
							id: user.Id,
							label: user.FullName,
							avatar: user._avatar,
						});
					}
				});
			}
		});

		let allUsers = Array.from(allUsersSet.values());

		let priorityList: any[] = this.dataSources.Priority?.map((priority: any) => {
			const code = parseInt(priority.Code);
			return {
				id: code,
				label: priority.Name,
				value: code,
				color: this.convertColorToCssColor(priority.Color.toLowerCase()),
			};
		});

		const cardShape = {
			label: true,
			description: true,
			progress: true,
			start_date: true,
			end_date: true,
			users: {
				show: true,
				values: allUsers,
			},
			priority: {
				show: true,
				values: priorityList,
			},
			color: true,
			menu: true,
			cover: false,
			attached: false,
		};

		const cardTemplate = ({ cardFields, selected, dragging, cardShape }, viewConfig, group1Selected) => {
			const { task, id, label, priority, users, start_date, end_date, status, progress, duration, row_custom_key, column_custom_key } = cardFields;

			const isShowEmptyFields = viewConfig.Layout.Card.IsEmptyFields;
			const isStackFields = viewConfig.Layout.Card.IsStackFields;
			const isColorColumns = viewConfig.Layout.Card.IsColorColumns;

			const options: Intl.DateTimeFormatOptions = {
				year: 'numeric',
				month: 'short',
				day: 'numeric',
				hour: 'numeric',
				minute: 'numeric',
				hour12: true,
			};

			if (viewConfig?.Fields) {
				const generateFieldsHtml = (fields, isShowEmptyFields, isStackFields) => {
					const fieldHtml = fields
						.map((field) => {
							const fieldValue = this.getTaskFieldValue(task, field);

							const show = isShowEmptyFields || fieldValue;
							const displayText = fieldValue ? fieldValue : isShowEmptyFields ? `${field.Name}: ` : '';
							const renderedText = field?.Code == 'Remark' && fieldValue ? this.sanitizeHtml(displayText) : this.escapeHtml(this.stripHtml(displayText));

							return show
								? `
            <div class="wx-card-field svelte-vhwr63">
              <span class="wx-date-value svelte-vhwr63">${renderedText}</span>
            </div>
          `
								: '';
						})
						.join('');
					return fieldHtml;
				};

				const fieldsHtml = this.showOnlyTaskName
					? `
            <div class="wx-card-field svelte-vhwr63">
              <span class="wx-date-value svelte-vhwr63">${this.escapeHtml(task?.Name)}</span>
            </div>
          `
					: generateFieldsHtml(viewConfig.Fields, isShowEmptyFields, isStackFields);
				let colorColumns = 'currentColor';
				if (group1Selected && this.dataSources[group1Selected]) {
					const selectedColor = this.dataSources[group1Selected].find((d) => String(d.Code) == String(column_custom_key))?.Color;
					colorColumns = this.convertColorToCssColor(selectedColor?.toLowerCase()) || colorColumns;
				}

				const style = isColorColumns ? `style="border-top: 4px solid ${colorColumns};"` : '';
				return `
          <div class="wx-content svelte-kqkezg"${style}>
              <div class="wx-card-header svelte-upffav">
              </div>
              <div class="wx-body svelte-kqkezg">
             
              </div>
     
              <div class="wx-footer ${isStackFields ? 'stack-fields' : 'no-stack-fields'} wx-with-content">
                 ${fieldsHtml}
              </div>
          </div>
    
        `;
			}
		};

		let viewConfig = [];
		if (this.groupByConfig?.ViewConfig) {
			if (this.groupByConfig?.SpaceView) {
				// get config in space
				let boardInSpace = this.groupByConfig.ViewConfig.find((d) => {
					return (
						d.Layout.View.Name == this.groupByConfig.ActiveView.Name &&
						d.Layout.View.Type == this.groupByConfig.ActiveView.Type &&
						d.Sort[0] == this.groupByConfig.ActiveView.Sort[0]
					);
				});
				if (boardInSpace?.GroupBy) {
					this.group1Selected = boardInSpace.GroupBy.Group1?.Code;
					this.group1Order = boardInSpace.GroupBy.Group1?.Sort;
					this.group2Selected = boardInSpace.GroupBy.Group2?.Code;
					this.group2Order = boardInSpace.GroupBy.Group2?.Sort;
					viewConfig = boardInSpace;
				}
			} else {
				// get config in view
				let boardInView = this.groupByConfig.ViewConfig.find((d) => {
					return (
						d.Layout.View.Name == this.groupByConfig.ActiveView.Name &&
						d.Layout.View.Type == this.groupByConfig.ActiveView.Type &&
						d.Sort[0] == this.groupByConfig.ActiveView.Sort[0]
					);
				});
				if (boardInView?.GroupBy) {
					this.group1Selected = boardInView.GroupBy.Group1?.Code;
					this.group1Order = boardInView.GroupBy.Group1?.Sort;
					this.group2Selected = boardInView.GroupBy.Group2?.Code;
					this.group2Order = boardInView.GroupBy.Group2?.Sort;
					viewConfig = boardInView;
				}
			}
		}

		this.board = new kanban.Kanban('#kanban_here', {
			rowKey: 'row_custom_key',
			columnKey: 'column_custom_key',
			cardShape,
			cardTemplate: kanban.template((card) => cardTemplate(card, viewConfig, this.group1Selected)),
			readonly: {
				edit: true,
				add: false,
				select: true,
				dnd: true,
			},
		});

		this.board.api.intercept('select-card', ({ id }) => {
			let task = this.items.find((d) => d.Id == id);
			if (task) {
				this.onOpenTask({ Id: task.Id, IDParent: task.IDParent });
			}
			return false;
		});

		this.board.api.intercept('add-card', (obj) => {
			if (!obj.before) {
				this.onOpenTask({ Id: 0, Status: obj.columnId, Type: obj.rowId });
			}
			return false;
		});

		this.board.api.intercept('duplicate-card', (obj) => {
			let task = this.items.find((d) => d.Id == obj.id);
			let duplicateTask = { ...task };
			duplicateTask.Id = 0;
			duplicateTask.Name = null;
			duplicateTask.CreatedBy = null;
			duplicateTask.CreatedDate = null;
			duplicateTask.ModifiedBy = null;
			duplicateTask.ModifiedDate = null;
			this.onOpenTask(duplicateTask);
		});

		let oldColumnId;
		let oldRowId;
		this.board.api.on('start-drag-card', (task) => {
			oldColumnId = task.columnId;
			oldRowId = task.rowId;
		});

		this.board.api.intercept('move-card', (task) => {
			if (String(task.columnId ?? '') == String(oldColumnId ?? '') && String(task.rowId ?? '') == String(oldRowId ?? '')) {
				return false;
			}

			const allowedFields = [
				'Code',
				'Name',
				'Type',
				'Status',
				'Remark',
				'StartDate',
				'EndDate',
				'Duration',
				'StartDatePlan',
				'EndDatePlan',
				'DurationPlan',
				'Deadline',
				'Progress',
				'Priority',
			];

			if (!allowedFields.includes(this.group1Selected) && !allowedFields.includes(this.group2Selected)) {
				this.env.showMessage('Changes are not allowed', 'warning');
				return false;
			}

			if (!allowedFields.includes(this.group1Selected) && allowedFields.includes(this.group2Selected)) {
				if (this.group1Selected && !allowedFields.includes(this.group1Selected)) {
					// only column change
					if (String(task.columnId) != oldColumnId) {
						this.env.showMessage('Changes are not allowed', 'warning');
						return false;
					}
				}
			}

			if (!allowedFields.includes(this.group2Selected) && allowedFields.includes(this.group1Selected)) {
				if (this.group2Selected && !allowedFields.includes(this.group2Selected)) {
					// only row change
					if (String(task.rowId) != oldRowId) {
						this.env.showMessage('Changes are not allowed', 'warning');
						return false;
					}
				}
			}

			let _task = {
				Id: task.id,
			};
			if (this.group1Selected) {
				_task[this.group1Selected] = task.columnId;
			}

			if (this.group2Selected) {
				_task[this.group2Selected] = task.rowId;
			}

			if (this.group1Selected == 'Type') {
				if (task.columnId !== 'Task' && task.columnId !== 'Todo') {
					this.env.showMessage('Changes are not allowed', 'warning');
					return false;
				}
			}
			if (this.group2Selected == 'Type') {
				if (task.rowId !== 'Task' && task.rowId !== 'Todo') {
					this.env.showMessage('Changes are not allowed', 'warning');
					return false;
				}
			}
			this.updateTask(_task);
		});

		this.loadKanban();
	}

	loadKanban() {
		if (!this.group1Selected) {
			return;
		}
		this.captureCollapsedState();
		const cards = this.items.map((task: any) => {
			return {
				task,
				id: task.Id,
				label: task.Name,
				priority: task.Priority,
				users: (task._members || []).map((d) => d.Id),
				start_date: task.StartDate.substring(0, 10),
				end_date: task.EndDate?.substring(0, 10),
				status: task.Status,
				progress: task.Progress * 100,
				duration: task.Duration,
				row_custom_key: task[this.group2Selected] ?? 'none',
				column_custom_key: task[this.group1Selected],
			};
		});

		//columns
		let columns;
		if (['Priority', 'Type', 'Status'].includes(this.group1Selected)) {
			columns = this.dataSources[this.group1Selected].reduce((task: any[], i: any) => {
				const label = i.Name;
				if (label !== null && label !== undefined) {
					const columnLabel = String(label);
					if (!task.some((column) => column.label == columnLabel)) {
						task.push({
							id: String(i.Code),
							label: columnLabel,
						});
					}
				}
				return task;
			}, []);
		} else {
			columns = this.items.reduce((task: any[], i: any) => {
				const label = i[this.group1Selected];
				if (label !== null && label !== undefined) {
					const columnLabel = String(label);
					if (!task.some((column) => column.label == columnLabel)) {
						task.push({
							id: label,
							label: columnLabel,
						});
					}
				}
				return task;
			}, []);
		}

		if (this.group1Order) {
			columns.sort((a, b) => {
				if (this.group1Order == 'asc') {
					return a.label.localeCompare(b.label);
				} else if (this.group1Order == 'desc') {
					return b.label.localeCompare(a.label);
				}
				return 0;
			});
		}

		let viewConfig = this.groupByConfig.ViewConfig.find((d) => {
			return (
				d.Layout.View.Name == this.groupByConfig.ActiveView.Name &&
				d.Layout.View.Type == this.groupByConfig.ActiveView.Type &&
				d.Sort[0] == this.groupByConfig.ActiveView.Sort[0]
			);
		});

		//collapsed columns
		if (viewConfig.Layout.Card.IsCollapseEmptyColumns) {
			columns.forEach((column: any) => {
				const hasTasks = cards.some((i) => i.column_custom_key == column.id);
				if (!hasTasks) {
					column.collapsed = true;
				}
			});
		}

		//rows
		let rows;
		if (['Priority', 'Type', 'Status'].includes(this.group2Selected)) {
			rows = this.dataSources[this.group2Selected].reduce((task: any[], i: any) => {
				const label = i.Name;
				if (label !== null && label !== undefined) {
					const rowLabel = String(label);
					if (!task.some((row) => row.label == rowLabel)) {
						task.push({
							id: String(i.Code),
							label: rowLabel,
						});
					}
				}
				return task;
			}, []);
		} else {
			rows = this.items.reduce((task: any[], i: any) => {
				const label = i[this.group2Selected];
				if (label !== null && label !== undefined) {
					const rowLabel = String(label);
					if (!task.some((row) => row.label == rowLabel)) {
						task.push({
							id: label,
							label: rowLabel,
						});
					}
				}
				return task;
			}, []);
		}
		if (rows.length == 0) {
			rows.push({
				id: 'none',
				label: '',
			});
		}

		//collapsed rows
		if (viewConfig.Layout.Card.IsCollapseEmptyColumns) {
			rows.forEach((row: any) => {
				const hasTasks = cards.some((i) => i.row_custom_key == row.id);
				if (!hasTasks) {
					row.collapsed = true;
				}
			});
		}

		if (this.group2Selected) {
			rows.sort((a, b) => {
				if (this.group2Order == 'asc') {
					return a.label.localeCompare(b.label);
				} else if (this.group2Order == 'desc') {
					return b.label.localeCompare(a.label);
				}
				return 0;
			});
		}

		this.applyCollapsedState(columns, rows);

		this.board.parse({
			columns,
			cards,
			rows,
		});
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

	updateTask(task) {
		return new Promise((resolve, reject) => {
			if (this.submitAttempt == false) {
				this.submitAttempt = true;
				this.pageProvider
					.save(task)
					.then((savedItem: any) => {
						let itemUpdate = this.items.find((d) => d.Id == savedItem.Id);
						if (itemUpdate) {
							if (this.group1Selected) {
								itemUpdate[this.group1Selected] = savedItem[this.group1Selected];
							}
							if (this.group2Selected) {
								itemUpdate[this.group2Selected] = savedItem[this.group2Selected];
							}
							this.loadKanban();
						} else {
							this.loadedData();
						}
						this.env.showMessage('Saving completed!', 'success');
						resolve(savedItem.Id);
						this.submitAttempt = false;
					})
					.catch((err) => {
						this.env.showMessage('Cannot save, please try again', 'danger');
						this.submitAttempt = false;
						reject(err);
					});
			}
		});
	}

	saveGroupBy() {
		//config template
		let submitItem: any = {
			Id: this.groupByConfig.Id,
			IDProject: this.groupByConfig.IDProject,
		};
		if (this.submitAttempt == false) {
			this.submitAttempt = true;
			let viewConfig = this.groupByConfig.ViewConfig;
			let layoutIndex = this.groupByConfig.ActiveView.Sort[0] - 1;
			if (layoutIndex >= 0 && layoutIndex < viewConfig.length) {
				viewConfig[layoutIndex].GroupBy = {
					Group1: { Code: this.group1Selected, Sort: this.group1Order },
					Group2: { Code: this.group2Selected, Sort: this.group2Order },
				};
			}

			submitItem.ViewConfig = JSON.stringify({ Views: viewConfig });
			const saveChange = (provider: any, submitItem: any) => {
				provider
					.save(submitItem)
					.then((result: any) => {
						this.groupByConfig.Id = result.Id;
						this.env.showMessage('View saved', 'success');
						this.submitAttempt = false;
						this.isGroupPopoverOpen = false;
						this.loadedData();
					})
					.catch((err) => {
						this.env.showMessage('Cannot save, please try again', 'danger');
						this.submitAttempt = false;
					});
			};

			const provider = this.groupByConfig.SpaceView ? this.spaceProvider : this.viewProvider;
			saveChange(provider, submitItem);
		}
	}

	getGroupName(selectedCode: any, level): string {
		if (level == 1) {
			const group = this.groupBy.level1.list.find((item) => item.Code == selectedCode);
			return group ? group.Name : selectedCode;
		} else {
			const group = this.groupBy.level2.list.find((item) => item.Code == selectedCode);
			return group ? group.Name : selectedCode;
		}
	}

	deleteGroup(e) {
		if (e == 'status') {
			this.group1Selected = null;
			this.group1Order = null;
		} else {
			this.group2Selected = null;
			this.group2Order = null;
		}
		this.saveGroupBy();
	}

	@Output() openTask = new EventEmitter();
	onOpenTask(task) {
		this.openTask.emit(task);
	}

	@Output() loaded = new EventEmitter();
	loadedData() {
		this.loaded.emit();
	}

	convertColorToCssColor(colorName) {
		const colorMap = {
			primary: '#005ce6',
			secondary: '#e1150b',
			tertiary: '#ffffff',
			success: '#67cb49',
			warning: '#ffc409',
			danger: '#eb445a',
			red: '#f44336',
			pink: '#e91e63',
			purple: '#9c27b0',
			blue: '#03a9f4',
			bluegreen: '#00bcd4',
			dark: '#26292c',
			medium: '#394951',
			light: '#f4f5f8',
		};

		return colorName && colorMap[colorName] ? `var(--ion-color-${colorName}, ${colorMap[colorName]})` : null;
	}

	//TODO: Remove empty functions
	statusOrder: any;
	prioritySelected: any;
	priorityOrder: any;
}
