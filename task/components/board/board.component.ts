import { CdkDragDrop, CdkDragStart, moveItemInArray, transferArrayItem } from '@angular/cdk/drag-drop';
import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, ChangeDetectionStrategy, ViewEncapsulation } from '@angular/core';
import { EnvService } from 'src/app/services/core/env.service';
import { PM_TaskProvider } from 'src/app/services/static/services.service';
import { TranslateService } from '@ngx-translate/core';
import { sortAxisDefs, sortCatalogBySortField, toggleColumnFlag } from '../../task-board-fields.util';

export interface BoardColumnDef {
	id: string;
	label: string;
	/** Ionic icon name — from SpaceStatus/Type/Priority Icon (not a CSS dot). */
	icon: string;
	tint: string;
	/** CSS `r, g, b` for pastel rgba wells/pills (Ionic `-rgb` token). */
	tintRgb: string;
	ink: string;
	collapsed: boolean;
	count: number;
}

export interface BoardCell {
	columnId: string;
	rowId: string;
	tasks: any[];
}

export interface BoardSwimlane {
	id: string;
	label: string;
	tint: string;
	collapsed: boolean;
	count: number;
	cells: BoardCell[];
}

@Component({
	encapsulation: ViewEncapsulation.None,
	selector: 'app-board',
	templateUrl: 'board.component.html',
	styleUrls: ['board.component.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class BoardComponent implements OnInit, OnDestroy {
	submitAttempt = false;
	columns: BoardColumnDef[] = [];
	swimlanes: BoardSwimlane[] = [];
	dropListIds: string[] = [];
	hasSwimlanes = false;
	/** Đang kéo card — phóng hit-area mọi cột */
	isBoardDragging = false;
	dataSources: any = {};
	statusTypeOrder = ['Active', 'Done', 'Closed'];
	group1Selected = 'Status';
	group1Order: string | null = null;
	group2Selected: string | null = null;
	group2Order: string | null = null;
	private rebuildTimer: any;
	private priorityMap = new Map<string, any>();
	private collapsedRows: Record<string, boolean> = {};
	private collapsedColumns: Record<string, boolean> = {};

	items: any[] = [];
	@Input() set _items(val: any) {
		this.items = val?.filter((task: any) => task.Type === 'Task' || task.Type === 'Todo') || [];
		this.queueRebuild();
	}

	private nameOnlyColumns: Record<string, boolean> = {};

	/** Active view Fields (minus Name title) — driven by Customize → ViewConfig.Fields */
	cardFields: { Code: string; Name: string; Icon: string; Color: string }[] = [];
	showRemarkOnCard = false;
	isStackFields = false;
	isEmptyFields = false;
	isCollapseEmptyColumns = false;
	isCollapseClosedColumns = false;
	isColorColumns = true;

	@Input() groupByConfig: any;
	@Input() statusList: any;
	@Input() viewList: any;
	@Input() listParent: any[] = [];

	@Output() openTask = new EventEmitter();
	@Output() loaded = new EventEmitter();

	private readonly dragAllowedFields = [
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

	constructor(
		public pageProvider: PM_TaskProvider,
		public env: EnvService,
		private translate: TranslateService
	) {}

	ngOnInit(): void {
		Promise.all([this.env.getType('TaskPriority'), this.env.getType('TaskType')]).then((values: any) => {
			const priorityData = (values[0] || []).map((i: any) => {
				const code = parseInt(i.Code, 10);
				return { ...i, Code: Number.isFinite(code) ? code : i.Code };
			});
			this.dataSources.Priority = sortCatalogBySortField(priorityData);
			this.dataSources.Type = sortCatalogBySortField(values[1] || []);
			this.dataSources.Status = this.sortSpaceStatus(this.statusList || []);
			this.priorityMap.clear();
			priorityData.forEach((p: any) => this.priorityMap.set(String(p.Code), p));
			this.syncGroupSelectionFromConfig();
			this.rebuildBoard();
		});
	}

	ngOnDestroy(): void {
		if (this.rebuildTimer) {
			clearTimeout(this.rebuildTimer);
		}
	}

	/** Called by task.page when view/group config changes. */
	refreshFromConfig() {
		this.dataSources.Status = this.sortSpaceStatus(this.statusList || []);
		this.syncGroupSelectionFromConfig();
		this.rebuildBoard();
	}

	syncGroupSelectionFromConfig() {
		const viewConfig = this.getActiveViewConfig();
		this.group1Selected = viewConfig?.GroupBy?.Group1?.Code || 'Status';
		this.group1Order = viewConfig?.GroupBy?.Group1?.Sort || null;
		this.group2Selected = viewConfig?.GroupBy?.Group2?.Code || null;
		this.group2Order = viewConfig?.GroupBy?.Group2?.Sort || null;
		this.hasSwimlanes = !!this.group2Selected;

		const card = viewConfig?.Layout?.Card || {};
		this.isStackFields = !!card.IsStackFields;
		this.isEmptyFields = !!card.IsEmptyFields;
		this.isCollapseEmptyColumns = !!card.IsCollapseEmptyColumns;
		this.isCollapseClosedColumns = !!card.IsCollapseClosedColumns;
		this.isColorColumns = card.IsColorColumns !== false;

		const fields = Array.isArray(viewConfig?.Fields) ? viewConfig.Fields : [];
		this.cardFields = fields
			.filter((f: any) => f?.Code && f.Code !== 'Name' && f.Code !== 'Remark')
			.map((f: any) => ({
				Code: f.Code,
				Name: f.Name || f.Code,
				Icon: f.Icon || '',
				Color: f.Color || '',
			}));
		this.showRemarkOnCard = fields.some((f: any) => f?.Code === 'Remark');
		// Fallback when config empty — Name+Owner like product default
		if (!this.cardFields.length && !this.showRemarkOnCard) {
			this.cardFields = [{ Code: 'IDOwner', Name: 'Owner', Icon: '', Color: '' }];
		}
	}

	getActiveViewConfig() {
		if (!this.groupByConfig?.ViewConfig || !this.groupByConfig?.ActiveView) {
			return null;
		}
		return this.groupByConfig.ViewConfig.find((d) => {
			return (
				d.Layout?.View?.Name == this.groupByConfig.ActiveView.Name &&
				d.Layout?.View?.Type == this.groupByConfig.ActiveView.Type &&
				d.Sort?.[0] == this.groupByConfig.ActiveView.Sort?.[0]
			);
		});
	}

	queueRebuild() {
		if (this.rebuildTimer) {
			clearTimeout(this.rebuildTimer);
		}
		this.rebuildTimer = setTimeout(() => this.rebuildBoard(), 0);
	}

	rebuildBoard() {
		this.syncGroupSelectionFromConfig();
		if (!this.group1Selected) {
			this.group1Selected = 'Status';
		}
		if (!this.dataSources.Status?.length && this.statusList?.length) {
			this.dataSources.Status = this.sortSpaceStatus(this.statusList || []);
		}

		const colDefs = this.buildAxisDefs(this.group1Selected, this.group1Order);
		const rowDefs = this.hasSwimlanes
			? this.buildAxisDefs(this.group2Selected!, this.group2Order)
			: [{ id: 'none', label: '', icon: '', tint: 'var(--ion-color-medium)', tintRgb: 'var(--ion-color-medium-rgb)', ink: 'var(--ion-color-medium-shade)', sort: null, typeOrder: null }];

		const cellMap = new Map<string, any[]>();
		colDefs.forEach((c) => {
			rowDefs.forEach((r) => cellMap.set(this.cellKey(r.id, c.id), []));
		});

		(this.items || []).forEach((task) => {
			const colId = String(task?.[this.group1Selected] ?? '');
			const rowId = this.hasSwimlanes ? String(task?.[this.group2Selected!] ?? '') : 'none';
			let key = this.cellKey(rowId, colId);
			if (!cellMap.has(key)) {
				const fallback = this.resolveAxisColor('medium');
				if (!colDefs.some((c) => c.id === colId) && colId) {
					colDefs.push({
						id: colId,
						label: this.translateLabel(colId),
						icon: 'radio-button-on',
						tint: fallback.tint,
						tintRgb: fallback.tintRgb,
						ink: fallback.ink,
						sort: null,
						typeOrder: null,
					});
				}
				if (this.hasSwimlanes && !rowDefs.some((r) => r.id === rowId) && rowId) {
					rowDefs.push({
						id: rowId,
						label: this.translateLabel(rowId),
						icon: 'radio-button-on',
						tint: fallback.tint,
						tintRgb: fallback.tintRgb,
						ink: fallback.ink,
						sort: null,
						typeOrder: null,
					});
				}
				const safeCol = colDefs.some((c) => c.id === colId) ? colId : colDefs[0]?.id;
				const safeRow = this.hasSwimlanes ? (rowDefs.some((r) => r.id === rowId) ? rowId : rowDefs[0]?.id) : 'none';
				if (!safeCol || safeRow == null) {
					return;
				}
				key = this.cellKey(safeRow, safeCol);
				if (!cellMap.has(key)) {
					cellMap.set(key, []);
				}
			}
			cellMap.get(key)!.push(task);
		});

		const plain = this.resolveAxisColor('medium');
		this.columns = colDefs.map((c) => {
			const count = rowDefs.reduce((sum, r) => sum + (cellMap.get(this.cellKey(r.id, c.id))?.length || 0), 0);
			const userSet = Object.prototype.hasOwnProperty.call(this.collapsedColumns, c.id);
			let collapsed = userSet ? !!this.collapsedColumns[c.id] : false;
			// Layout.Card.IsCollapseEmptyColumns — auto-collapse empty unless user expanded
			if (this.isCollapseEmptyColumns && count === 0 && !userSet) {
				collapsed = true;
			}
			// Layout.Card.IsCollapseClosedColumns — mặc định thu cột Status Type=Closed
			if (this.isCollapseClosedColumns && !userSet && this.isClosedStatusColumn(c.id)) {
				collapsed = true;
			}
			const useColor = this.isColorColumns;
			return {
				id: c.id,
				label: c.label,
				icon: c.icon || 'radio-button-on',
				tint: useColor ? c.tint : plain.tint,
				tintRgb: useColor ? c.tintRgb || plain.tintRgb : plain.tintRgb,
				ink: useColor ? c.ink || plain.ink : plain.ink,
				collapsed,
				count,
			};
		});

		this.swimlanes = rowDefs.map((r) => {
			const cells: BoardCell[] = this.columns.map((c) => ({
				columnId: c.id,
				rowId: r.id,
				tasks: cellMap.get(this.cellKey(r.id, c.id)) || [],
			}));
			const count = cells.reduce((sum, cell) => sum + cell.tasks.length, 0);
			const collapsed = Object.prototype.hasOwnProperty.call(this.collapsedRows, r.id) ? this.collapsedRows[r.id] : false;
			return {
				id: r.id,
				label: r.label,
				tint: r.tint,
				collapsed,
				count,
				cells,
			};
		});

		this.refreshDropListIds();
	}

	private buildAxisDefs(
		field: string,
		order: string | null
	): { id: string; label: string; icon: string; tint: string; tintRgb: string; ink: string; sort: number | null; typeOrder: number | null }[] {
		let defs: { id: string; label: string; icon: string; tint: string; tintRgb: string; ink: string; sort: number | null; typeOrder: number | null }[] = [];
		if (['Priority', 'Type', 'Status'].includes(field) && this.dataSources[field]?.length) {
			defs = this.dataSources[field].map((i: any) => {
				const resolved = this.resolveAxisColor(i.Color);
				const sortNum = Number(i.Sort);
				const typeIndex = field === 'Status' ? this.statusTypeOrder.indexOf(i.Type) : -1;
				return {
					id: String(i.Code),
					label: this.translateLabel(String(i.Name ?? i.Code)),
					icon: this.resolveAxisIcon(field, i),
					tint: resolved.tint,
					tintRgb: resolved.tintRgb,
					ink: resolved.ink,
					sort: Number.isFinite(sortNum) ? sortNum : null,
					typeOrder: field === 'Status' ? (typeIndex === -1 ? this.statusTypeOrder.length : typeIndex) : null,
				};
			});
		} else {
			const seen = new Set<string>();
			(this.items || []).forEach((task) => {
				const raw = task?.[field];
				if (raw === null || raw === undefined || raw === '') {
					return;
				}
				const id = String(raw);
				if (seen.has(id)) {
					return;
				}
				seen.add(id);
				const resolved = field === 'Priority' ? this.resolvePriorityColor(id) : this.resolveAxisColor('primary');
				const catalog = (this.dataSources[field] || []).find((row: any) => String(row?.Code) === id);
				const sortNum = Number(catalog?.Sort);
				defs.push({
					id,
					label: this.translateLabel(id),
					icon: field === 'Priority' ? 'flag' : 'radio-button-on',
					tint: resolved.tint,
					tintRgb: resolved.tintRgb,
					ink: resolved.ink,
					sort: Number.isFinite(sortNum) ? sortNum : null,
					typeOrder: null,
				});
			});
		}

		return sortAxisDefs(defs, order);
	}

	cellKey(rowId: string, columnId: string) {
		return `${rowId}::${columnId}`;
	}

	listId(rowId: string, columnId: string) {
		return `pm-board-cell-${rowId}__${columnId}`;
	}

	refreshDropListIds() {
		const ids: string[] = [];
		this.swimlanes.forEach((lane) => {
			if (lane.collapsed) {
				return;
			}
			lane.cells.forEach((cell) => {
				const col = this.columns.find((c) => c.id === cell.columnId);
				if (col?.collapsed) {
					return;
				}
				ids.push(this.listId(cell.rowId, cell.columnId));
			});
		});
		this.dropListIds = ids;
	}

	visibleColumns(): BoardColumnDef[] {
		return this.columns.filter((c) => !c.collapsed);
	}

	/** Group1=Status và SpaceStatus.Type === Closed */
	private isClosedStatusColumn(columnId: string): boolean {
		if (this.group1Selected !== 'Status') {
			return false;
		}
		const row = (this.dataSources.Status || []).find((s: any) => String(s?.Code) === String(columnId));
		return String(row?.Type || '').trim() === 'Closed';
	}

	toggleColumn(column: BoardColumnDef) {
		column.collapsed = !column.collapsed;
		this.collapsedColumns[column.id] = column.collapsed;
		this.refreshDropListIds();
	}

	/** Swimlane: put vertical label on first open lane only (continuous strip look). */
	isFirstVisibleLane(lane: BoardSwimlane): boolean {
		const first = (this.swimlanes || []).find((l) => !l.collapsed);
		return !!first && first.id === lane.id;
	}

	toggleSwimlane(lane: BoardSwimlane) {
		lane.collapsed = !lane.collapsed;
		this.collapsedRows[lane.id] = lane.collapsed;
		this.refreshDropListIds();
	}

	onOpenTask(task: any) {
		this.openTask.emit(task);
	}

	loadedData() {
		this.loaded.emit();
	}

	openNewCardInCell(columnId: string, rowId: string) {
		const payload: any = { Id: 0 };
		payload[this.group1Selected || 'Status'] = this.castAxisValue(this.group1Selected || 'Status', columnId);
		if (this.hasSwimlanes && this.group2Selected && rowId !== 'none') {
			payload[this.group2Selected] = this.castAxisValue(this.group2Selected, rowId);
		}
		this.onOpenTask(payload);
	}

	/** Column header + — ClickUp quick-add into that Status (Group1). */
	openNewCardInColumn(columnId: string) {
		const payload: any = { Id: 0 };
		payload[this.group1Selected || 'Status'] = this.castAxisValue(this.group1Selected || 'Status', columnId);
		this.onOpenTask(payload);
	}

	/** Swimlane division header + — ClickUp board-division-header-button (Group2 only). */
	openNewCardInLane(lane: BoardSwimlane) {
		const payload: any = { Id: 0 };
		if (this.hasSwimlanes && this.group2Selected && lane?.id && lane.id !== 'none') {
			payload[this.group2Selected] = this.castAxisValue(this.group2Selected, lane.id);
		}
		this.onOpenTask(payload);
	}

	onCardClick(task: any, event: Event) {
		event.stopPropagation();
		this.onOpenTask({ Id: task.Id, IDParent: task.IDParent });
	}

	hasRemarkHtml(task: any) {
		return !!String(task?.Remark || '')
			.replace(/<[^>]*>/g, '')
			.trim();
	}

	openTaskFromRemark(task: any, event: Event) {
		event.stopPropagation();
		this.onOpenTask({ Id: task.Id, IDParent: task.IDParent });
	}

	/**
	 * Preview mặc định CDK (điểm bấm + width).
	 * Host trong suốt; class duy nhất `.pm-board-drag-preview` = cả card xoay + radius + glass.
	 */
	onCardDragStarted(event: CdkDragStart) {
		this.isBoardDragging = true;
		const ev = event.event;
		const clientX = ev instanceof TouchEvent ? ev.touches[0]?.clientX ?? ev.changedTouches[0]?.clientX ?? 0 : (ev as MouseEvent).clientX;
		const clientY = ev instanceof TouchEvent ? ev.touches[0]?.clientY ?? ev.changedTouches[0]?.clientY ?? 0 : (ev as MouseEvent).clientY;

		requestAnimationFrame(() => {
			const preview = document.querySelector('.cdk-drag-preview.pm-board-card') as HTMLElement | null;
			if (!preview || preview.querySelector('.pm-board-drag-preview')) {
				return;
			}
			preview.classList.add('pm-board-drag-preview-host');

			const rect = preview.getBoundingClientRect();
			const originX = Math.max(0, clientX - rect.left);
			const originY = Math.max(0, clientY - rect.top);

			const face = document.createElement('div');
			face.className = 'pm-board-drag-preview';
			face.style.transformOrigin = `${originX}px ${originY}px`;
			while (preview.firstChild) {
				face.appendChild(preview.firstChild);
			}
			preview.appendChild(face);
		});
	}

	onCardDragEnded() {
		this.isBoardDragging = false;
	}

	onDrop(event: CdkDragDrop<any[]>, cell: BoardCell) {
		// Pointer ngoài list (gap / ngoài board) → CDK vẫn fire drop; bỏ qua để card về chỗ cũ
		if (!event.isPointerOverContainer) {
			return;
		}

		if (event.previousContainer === event.container) {
			moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
			return;
		}

		const task = event.item?.data ?? event.previousContainer.data[event.previousIndex];
		if (!task) {
			return;
		}

		const colChanged = String(task[this.group1Selected] ?? '') !== String(cell.columnId);
		const rowChanged = this.hasSwimlanes && this.group2Selected ? String(task[this.group2Selected] ?? '') !== String(cell.rowId) : false;

		if (colChanged && !this.dragAllowedFields.includes(this.group1Selected)) {
			this.env.showMessage('Changes are not allowed', 'warning');
			return;
		}
		if (rowChanged && this.group2Selected && !this.dragAllowedFields.includes(this.group2Selected)) {
			this.env.showMessage('Changes are not allowed', 'warning');
			return;
		}
		if (this.group1Selected === 'Type' && cell.columnId !== 'Task' && cell.columnId !== 'Todo') {
			this.env.showMessage('Changes are not allowed', 'warning');
			return;
		}
		if (this.group2Selected === 'Type' && cell.rowId !== 'Task' && cell.rowId !== 'Todo') {
			this.env.showMessage('Changes are not allowed', 'warning');
			return;
		}

		transferArrayItem(event.previousContainer.data, event.container.data, event.previousIndex, event.currentIndex);

		const patch: any = { Id: task.Id };
		if (colChanged) {
			patch[this.group1Selected] = this.castAxisValue(this.group1Selected, cell.columnId);
			task[this.group1Selected] = patch[this.group1Selected];
		}
		if (rowChanged && this.group2Selected) {
			patch[this.group2Selected] = this.castAxisValue(this.group2Selected, cell.rowId);
			task[this.group2Selected] = patch[this.group2Selected];
		}

		if (colChanged || rowChanged) {
			this.updateTask(patch);
		}
	}

	castAxisValue(field: string, rawId: string) {
		if (field === 'Priority') {
			const n = parseInt(rawId, 10);
			return Number.isFinite(n) ? n : rawId;
		}
		return rawId;
	}

	updateTask(task: any) {
		return new Promise((resolve, reject) => {
			if (this.submitAttempt) {
				return;
			}
			this.submitAttempt = true;
			const statusTouched =
				Object.prototype.hasOwnProperty.call(task, 'Status') || this.group1Selected === 'Status' || this.group2Selected === 'Status';
			this.pageProvider
				.save(task)
				.then((savedItem: any) => {
					if (statusTouched) {
						this.loadedData();
					} else {
						const itemUpdate = this.items.find((d) => d.Id == savedItem.Id);
						if (itemUpdate) {
							if (this.group1Selected) {
								itemUpdate[this.group1Selected] = savedItem[this.group1Selected];
							}
							if (this.group2Selected) {
								itemUpdate[this.group2Selected] = savedItem[this.group2Selected];
							}
							this.rebuildBoard();
						} else {
							this.loadedData();
						}
					}
					this.env.showMessage('Saving completed!', 'success');
					resolve(savedItem.Id);
					this.submitAttempt = false;
				})
				.catch((err) => {
					this.env.showMessage('Cannot save, please try again', 'danger');
					this.submitAttempt = false;
					this.loadedData();
					reject(err);
				});
		});
	}

	ownerName(task: any): string {
		return task?._Staff?.FullName || '';
	}

	isColumnNameOnly(columnId: string) {
		return !!this.nameOnlyColumns?.[columnId];
	}

	toggleColumnNameOnly(columnId: string, event?: Event) {
		event?.stopPropagation();
		this.nameOnlyColumns = toggleColumnFlag(this.nameOnlyColumns, columnId);
	}

	/** Visible card meta rows from Customize Shown fields. */
	visibleCardFields(task?: any) {
		const fields = this.cardFields || [];
		if (this.isEmptyFields || !task) {
			return fields;
		}
		return fields.filter((field) => !this.isFieldValueEmpty(task, field.Code));
	}

	isFieldValueEmpty(task: any, code: string): boolean {
		if (code === 'IDOwner') {
			return !this.ownerName(task);
		}
		if (code === 'Priority') {
			return task?.Priority === null || task?.Priority === undefined || task?.Priority === '';
		}
		if (['Deadline', 'EndDate', 'EndDatePlan', 'StartDate', 'StartDatePlan'].includes(code)) {
			return !task?.[code];
		}
		const v = task?.[code];
		return v === null || v === undefined || v === '';
	}

	fieldIcon(field: { Code: string; Icon?: string }): string {
		if (field.Icon) {
			return field.Icon;
		}
		const map: Record<string, string> = {
			IDOwner: 'person-circle-outline',
			Priority: 'flag',
			Status: 'radio-button-on',
			Type: 'pricetag-outline',
			Deadline: 'calendar-outline',
			EndDate: 'calendar-outline',
			EndDatePlan: 'calendar-outline',
			StartDate: 'calendar-outline',
			StartDatePlan: 'calendar-outline',
			Progress: 'stats-chart-outline',
			Code: 'barcode-outline',
		};
		return map[field.Code] || 'ellipse-outline';
	}

	fieldDisplayValue(task: any, code: string): string {
		if (code === 'IDOwner') {
			return this.ownerName(task) || this.translateLabel('Unassigned');
		}
		if (code === 'Priority') {
			return this.priorityInfo(task)?.name || '';
		}
		if (['Status', 'Type'].includes(code)) {
			const list = this.dataSources[code] || [];
			const row = list.find((i: any) => String(i.Code) === String(task?.[code]));
			return this.translateLabel(row?.Name || String(task?.[code] ?? ''));
		}
		if (['Deadline', 'EndDate', 'EndDatePlan', 'StartDate', 'StartDatePlan', 'CreatedDate', 'ModifiedDate'].includes(code)) {
			const raw = task?.[code];
			if (!raw) {
				return '';
			}
			const date = new Date(raw);
			if (isNaN(date.getTime())) {
				return String(raw);
			}
			const day = String(date.getDate()).padStart(2, '0');
			const month = String(date.getMonth() + 1).padStart(2, '0');
			const year = String(date.getFullYear()).slice(-2);
			return `${month}/${day}/${year}`;
		}
		if (code === 'Progress') {
			const n = Number(task?.Progress);
			return Number.isFinite(n) ? `${n}%` : '';
		}
		const v = task?.[code];
		return v === null || v === undefined ? '' : String(v);
	}

	fieldIsOverdue(task: any, code: string): boolean {
		return ['Deadline', 'EndDate', 'EndDatePlan'].includes(code) && this.isOverdue(task);
	}

	fieldPriorityColor(task: any, code: string): string | null {
		if (code !== 'Priority') {
			return null;
		}
		return this.priorityInfo(task)?.color || null;
	}

	dueDate(task: any): Date | null {
		const raw = task?.Deadline || task?.EndDatePlan || task?.EndDate;
		if (!raw) {
			return null;
		}
		const date = new Date(raw);
		return isNaN(date.getTime()) ? null : date;
	}

	dueDateLabel(task: any): string {
		const date = this.dueDate(task);
		if (!date) {
			return '';
		}
		const day = String(date.getDate()).padStart(2, '0');
		const month = String(date.getMonth() + 1).padStart(2, '0');
		const year = String(date.getFullYear()).slice(-2);
		return `${month}/${day}/${year}`;
	}

	isOverdue(task: any): boolean {
		const date = this.dueDate(task);
		if (!date) {
			return false;
		}
		const end = new Date(date);
		end.setHours(23, 59, 59, 999);
		const status = String(task?.Status || '').toLowerCase();
		return end.getTime() < Date.now() && status !== 'done' && status !== 'closed';
	}

	priorityInfo(task: any): { name: string; color: string } | null {
		if (task?.Priority === null || task?.Priority === undefined || task?.Priority === '') {
			return null;
		}
		const row = this.priorityMap.get(String(task.Priority));
		const name = this.translateLabel(row?.Name || String(task.Priority));
		const color = this.resolveAxisColor(row?.Color).tint || this.resolvePriorityColor(task.Priority).tint;
		return { name, color };
	}

	resolvePriorityColor(code: any): { tint: string; tintRgb: string; ink: string } {
		const n = Number(code);
		if (n === 1) return this.resolveAxisColor('danger');
		if (n === 2) return this.resolveAxisColor('warning');
		return this.resolveAxisColor('primary');
	}

	trackColumn(_: number, col: BoardColumnDef) {
		return col.id;
	}

	trackLane(_: number, lane: BoardSwimlane) {
		return lane.id;
	}

	trackCell(_: number, cell: BoardCell) {
		return this.cellKey(cell.rowId, cell.columnId);
	}

	trackTask(_: number, task: any) {
		return task?.Id;
	}

	columnById(columnId: string) {
		return this.columns.find((c) => c.id === columnId);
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

	translateLabel(label: string) {
		if (!label) {
			return '';
		}
		const translated = this.translate.instant(label);
		return translated && translated !== label ? translated : label;
	}

	/**
	 * ClickUp status header uses indicator icons (open dashed / ring+dot / closed check) — not a CSS dot.
	 * Prefer SpaceStatus.Icon; else map Type like space-detail default.
	 */
	resolveAxisIcon(field: string, row: any): string {
		const fromRow = String(row?.Icon || '').trim();
		if (fromRow) {
			return fromRow;
		}
		if (field === 'Priority') {
			return 'flag';
		}
		if (field === 'Type') {
			return 'pricetag-outline';
		}
		const type = String(row?.Type || '').trim();
		if (type === 'Done') {
			return 'checkmark-circle';
		}
		if (type === 'Closed') {
			return 'close-circle';
		}
		// Active / open — ring indicator (ClickUp open / custom status)
		return 'radio-button-on';
	}

	/** Map status/priority Color → Ionic token (or safe medium). Pastel pills use shade ink, not contrast. */
	resolveAxisColor(colorName: any): { tint: string; tintRgb: string; ink: string } {
		const key = String(colorName || '')
			.trim()
			.toLowerCase()
			.replace(/^ion-color-/, '');
		const ionic = ['primary', 'secondary', 'tertiary', 'success', 'warning', 'danger', 'dark', 'medium', 'light'];
		if (ionic.includes(key)) {
			// Pastel board: keep distinct hues (ClickUp-like). light/dark → medium; tertiary → primary (blue review).
			let token = key;
			if (key === 'light' || key === 'dark') token = 'medium';
			else if (key === 'tertiary') token = 'primary';
			return {
				tint: `var(--ion-color-${token})`,
				tintRgb: `var(--ion-color-${token}-rgb)`,
				ink: `var(--ion-color-${token}-shade)`,
			};
		}
		if (key === 'red') return this.resolveAxisColor('danger');
		if (key === 'blue') return this.resolveAxisColor('primary');
		if (key === 'pink' || key === 'purple') return this.resolveAxisColor('secondary');
		if (key === 'bluegreen') return this.resolveAxisColor('success');
		if (key.startsWith('#') && (key.length === 4 || key.length === 7)) {
			return { tint: key, tintRgb: 'var(--ion-color-medium-rgb)', ink: 'var(--ion-color-medium-shade)' };
		}
		return {
			tint: 'var(--ion-color-medium)',
			tintRgb: 'var(--ion-color-medium-rgb)',
			ink: 'var(--ion-color-medium-shade)',
		};
	}
}
