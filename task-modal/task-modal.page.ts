import { Component, ChangeDetectorRef, SecurityContext, ChangeDetectionStrategy } from '@angular/core';
import { NavController, ModalController, NavParams, LoadingController, AlertController } from '@ionic/angular/lazy';
import { PageBase } from 'src/app/page-base';
import { ActivatedRoute } from '@angular/router';
import { EnvService } from 'src/app/services/core/env.service';

import { FormBuilder, FormControl, Validators } from '@angular/forms';
import { HRM_StaffProvider, PM_TaskLinkProvider, PM_TaskProvider } from 'src/app/services/static/services.service';
import { lib } from 'src/app/services/static/global-functions';
import { DomSanitizer } from '@angular/platform-browser';
import { defaultTaskTypeForParent } from '../task/task-default-type.util';

@Component({
	selector: 'app-task-modal',
	templateUrl: './task-modal.page.html',
	styleUrls: ['./task-modal.page.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	standalone: false,
})
export class TaskModalPage extends PageBase {
	parentTask = null;
	space = null;
	typeList = [];
	isEditMode = false;
	/** Parent opens form-2columns sheet when true (Id>0 View uses form-1column). */
	forceEditMode = false;
	/** Edit: collapse empty schedule fields until user expands. */
	showAllScheduleFields = false;

	formDataSources: any = {
		Type: [],
		Status: [],
		IDParent: null,
		Priority: [],
		IDSpace: null,
	};

	constructor(
		public pageProvider: PM_TaskProvider,
		public taskLinkService: PM_TaskLinkProvider,
		public env: EnvService,
		public navCtrl: NavController,
		public route: ActivatedRoute,
		public modalController: ModalController,
		public staffProvider: HRM_StaffProvider,
		public alertCtrl: AlertController,
		public navParams: NavParams,
		public formBuilder: FormBuilder,
		public cdr: ChangeDetectorRef,
		public loadingController: LoadingController,
		private sanitizer: DomSanitizer
	) {
		super();
		this.pageConfig.isDetailPage = true;
		this.isAutoSave = false;
		this.formGroup = formBuilder.group({
			IDBranch: [this.env.selectedBranch],
			IDOpportunity: [''],
			IDLead: [''],
			IDProject: [''],
			IDSpace: [''],
			IDOwner: [null],
			IDParent: [''],
			Id: new FormControl({ value: '', disabled: true }),
			Code: [''],
			Name: ['', Validators.required],
			Type: ['', Validators.required],
			Status: ['', Validators.required],
			Remark: [''],
			Sort: [''],
			StartDate: ['', Validators.required],
			EndDate: [''],
			PredictedClosingDate: [''],
			Duration: [''],
			ExpectedRevenue: [''],
			BudgetedCost: [''],
			ActualCost: [''],
			ActualRevenue: [''],
			StartDatePlan: [''],
			EndDatePlan: [''],
			DurationPlan: [''],
			Deadline: [''],
			Progress: [''],
			IsOpen: [''],
			Priority: [''],
			IsUnscheduled: [''],
			IsSplited: [''],
			IsDisabled: new FormControl({ value: '', disabled: true }),
			IsDeleted: new FormControl({ value: '', disabled: true }),
			CreatedBy: new FormControl({ value: '', disabled: true }),
			CreatedDate: new FormControl({ value: '', disabled: true }),
			ModifiedBy: new FormControl({ value: '', disabled: true }),
			ModifiedDate: new FormControl({ value: '', disabled: true }),
		});
	}

	preLoadData(event) {
		Promise.all([this.env.getType('TaskPriority'), this.env.getType('TaskType')]).then((values: any) => {
			this.formDataSources.Priority = values[0];
			this.typeList = values[1];
			this.formDataSources.Status = this.space.statusList;

			this.formDataSources.Priority.forEach((i) => {
				i.Code = parseInt(i.Code, 10);
			});
			this.getTypeDataSourceByParentTaskType();

			this.loadedData(event);
		});

		this.formDataSources.IDSpace = [this.space];

		this.formDataSources.IDOwner = this.buildSelectDataSource((term) => {
			return this.staffProvider.search({ Take: 20, Skip: 0, Keyword: term });
		});

		this.formDataSources.IDParent = this.buildSelectDataSource((term) => {
			return this.pageProvider.search({
				Take: 20,
				Skip: 0,
				Keyword: term,
				IDSpace: this.space?.Id,
				Type_in: JSON.stringify(this.getParentTaskTypeByTaskType(this.item?.Type)),
				Id_ne: this.formGroup.controls.Id.value,
				AllParent: true,
			});
		}, true);

		this.formDataSources.IDOwner.initSearch();
		this.formDataSources.IDParent.initSearch();

		if (this.parentTask) this.formDataSources.IDParent.selected.push(this.parentTask);
		if (this.item._Staff) this.formDataSources.IDOwner.selected.push(this.item._Staff);
	}

	loadedData(event) {
		super.loadedData(event);
		this.sanitizeRemarkControl(false);
		// View mode default when opening existing task; create / forceEdit stay in edit
		this.isEditMode = this.forceEditMode || !(this.item?.Id > 0);

		if (!this.item.Id) {
			this.formGroup.controls.IDBranch.markAsDirty();

			if (this.item.Type) this.formGroup.controls.Type.setValue(this.item.Type);
			else {
				const allowedCodes = (this.formDataSources.Type || []).map((item) => item.Code);
				this.formGroup.controls.Type.setValue(defaultTaskTypeForParent(this.parentTask?.Type, allowedCodes));
			}
			this.formGroup.controls.Type.markAsDirty();

			if (this.item.StartDate) this.formGroup.controls.StartDate.setValue(this.item.StartDate);
			else this.formGroup.controls.StartDate.setValue(lib.dateFormat(new Date(), 'yyyy-mm-ddThh:MM:ss').slice(0, 19).slice(0, 13) + ':00:00');
			this.formGroup.controls.StartDate.markAsDirty();

			if (this.parentTask) {
				this.formGroup.controls.IDParent.setValue(this.parentTask.Id);
				this.formGroup.controls.IDParent.markAsDirty();
			}
			if (this.item.StartDatePlan) this.formGroup.controls.StartDatePlan.setValue(this.item.StartDatePlan);
			else this.formGroup.controls.StartDatePlan.setValue(lib.dateFormat(new Date(), 'yyyy-mm-ddThh:MM:ss').slice(0, 19).slice(0, 13) + ':00:00');
			this.formGroup.controls.StartDatePlan.markAsDirty();

			this.formGroup.controls.IDSpace.setValue(this.space.Id);
			this.formGroup.controls.IDSpace.markAsDirty();

			if (this.item.Status) this.formGroup.controls.Status.markAsDirty();
			if (this.item.EndDate) this.formGroup.controls.EndDate.markAsDirty();
			if (this.item.EndDatePlan) this.formGroup.controls.EndDatePlan.markAsDirty();
			if (this.item.Duration) this.formGroup.controls.Duration.markAsDirty();
			if (this.item.DurationPlan) this.formGroup.controls.DurationPlan.markAsDirty();
			if (this.item.Deadline) this.formGroup.controls.Deadline.markAsDirty();

			if (this.item.IDOwner || this.item._Staff) {
				this.formGroup.controls.IDOwner.setValue(this.item._Staff?.Id || this.item.IDOwner);
				this.formGroup.controls.IDOwner.markAsDirty();
			}
			if (this.item.Priority) this.formGroup.controls.Priority.markAsDirty();
		}
		this.normalizeDataSourceValues();
		let listType = [...new Set(this.formDataSources.Status.map((o) => o.Type))].map((o) => {
			return {
				Id: lib.generateUID(),
				Code: o,
				Name: o,
			};
		});
		listType.forEach((x) => {
			this.formDataSources.Status.map((o) => {
				if (o.Type == x.Code) o.IDParent = x.Id;
			});
		});
		this.formDataSources.Status = [...this.formDataSources.Status, ...listType];

		const statusCode = this.item?.Status || this.formGroup.controls.Status.value;
		lib.buildFlatTree(this.formDataSources.Status, []).then((resp: any) => {
			this.formDataSources.Status = [...resp];
			this.formDataSources.Status.filter((o) => !o.IDParent).forEach((x) => (x.disabled = true));
			this.rebindStatus(statusCode);
			this.cdr.detectChanges();
		});

		this.normalizeDateControlsForInput();
	}

	enterEdit() {
		if (!this.pageConfig.canEdit && this.item?.Id) return;
		// View sheet is form-1column; Edit needs form-2columns — dismiss and reopen
		if (this.item?.Id > 0 && !this.forceEditMode && !this.isEditMode) {
			this.modalController.dismiss({ Id: this.item.Id }, 'enter-edit');
			return;
		}
		this.isEditMode = true;
		this.showAllScheduleFields = false;
		this.rebindStatus(this.item?.Status || this.formGroup.controls.Status.value);
		this.normalizeDateControlsForInput();
		this.cdr.detectChanges();
	}

	cancelEdit() {
		if (!(this.item?.Id > 0)) {
			this.closeModal();
			return;
		}
		if (this.formGroup.dirty) {
			this.formGroup.patchValue(this.item);
			this.sanitizeRemarkControl(false);
			this.normalizeDataSourceValues();
			this.formGroup.markAsPristine();
		}
		// Edit sheet is form-2columns (forceEdit); View needs form-1column — reopen
		if (this.forceEditMode) {
			this.modalController.dismiss({ Id: this.item.Id }, 'cancel-edit');
			return;
		}
		this.isEditMode = false;
		this.showAllScheduleFields = false;
	}

	/** Show StartDate always; optional schedule fields only when valued or expanded. */
	showScheduleField(controlName: string): boolean {
		if (controlName == 'StartDate') {
			return true;
		}
		if (this.showAllScheduleFields) {
			return true;
		}
		const value = this.formGroup?.controls?.[controlName]?.value;
		if (value === null || value === undefined || value === '') {
			return false;
		}
		return true;
	}

	get hasCollapsedScheduleFields(): boolean {
		const optional = ['EndDate', 'Duration', 'Deadline', 'StartDatePlan', 'EndDatePlan', 'DurationPlan'];
		return optional.some((name) => !this.showScheduleField(name));
	}

	expandScheduleFields() {
		this.showAllScheduleFields = true;
	}

	get viewStatusName(): string {
		return this.lookupStatus()?.Name || this.item?.Status || '';
	}

	get viewStatusColor(): string {
		return this.lookupStatus()?.Color || 'medium';
	}

	get viewPriorityName(): string {
		return this.lookupPriority()?.Name || '';
	}

	get viewPriorityColor(): string {
		return this.lookupPriority()?.Color || 'medium';
	}

	get viewTypeName(): string {
		return this.lookupType()?.Name || this.item?.Type || '';
	}

	get viewTypeIcon(): string {
		return this.lookupType()?.Icon || '';
	}

	get viewTypeColor(): string {
		return this.lookupType()?.Color || 'medium';
	}

	get viewOwnerName(): string {
		return this.item?._Staff?.FullName || this.formDataSources.IDOwner?.selected?.[0]?.FullName || '—';
	}

	get viewParentName(): string {
		return this.parentTask?.Name || this.formDataSources.IDParent?.selected?.[0]?.Name || '—';
	}

	get viewSpaceName(): string {
		return this.space?.Name || '—';
	}

	formatViewDate(value: any): string {
		if (!value) return '—';
		const formatted = lib.dateFormat(value, 'dd/mm/yyyy hh:MM');
		return formatted || '—';
	}

	hasViewValue(value: any): boolean {
		if (value === null || value === undefined) return false;
		const text = String(value).trim();
		return text !== '' && text !== '—' && text !== 'None';
	}

	hasViewDate(value: any): boolean {
		return !!value && this.formatViewDate(value) !== '—';
	}

	get hasViewProgress(): boolean {
		const raw = this.item?.Progress ?? this.formGroup?.controls?.Progress?.value;
		return raw !== null && raw !== undefined && raw !== '';
	}

	/** 0–100 for label; null when missing */
	get viewProgressPercent(): number | null {
		const raw = this.item?.Progress ?? this.formGroup?.controls?.Progress?.value;
		if (raw === null || raw === undefined || raw === '') {
			return null;
		}
		const num = Number(raw);
		if (isNaN(num)) {
			return null;
		}
		const pct = num <= 1 ? Math.round(num * 100) : Math.round(num);
		return Math.max(0, Math.min(100, pct));
	}

	get viewProgressLabel(): string {
		const pct = this.viewProgressPercent;
		return pct === null ? '—' : pct + '%';
	}

	/** 0–1 for ion-progress-bar */
	get viewProgressRatio(): number {
		const pct = this.viewProgressPercent;
		return pct === null ? 0 : pct / 100;
	}

	/** Quiet meta line — Owner · Space · Parent (Progress has its own bar) */
	get viewMetaSegments(): { key: string; value: string }[] {
		const segs: { key: string; value: string }[] = [];
		if (this.hasViewValue(this.viewOwnerName)) {
			segs.push({ key: 'Owner', value: this.viewOwnerName });
		}
		if (this.hasViewValue(this.viewSpaceName)) {
			segs.push({ key: 'Space', value: this.viewSpaceName });
		}
		if (this.hasViewValue(this.viewParentName)) {
			segs.push({ key: 'Parent', value: this.viewParentName });
		}
		const duration = this.item?.Duration || this.formGroup?.controls?.Duration?.value;
		if (this.hasViewValue(duration)) {
			segs.push({ key: 'Duration', value: String(duration) });
		}
		const durationPlan = this.item?.DurationPlan || this.formGroup?.controls?.DurationPlan?.value;
		if (this.hasViewValue(durationPlan)) {
			segs.push({ key: 'Duration plan', value: String(durationPlan) });
		}
		return segs;
	}

	/** Secondary date line — Start · End · Deadline · plans */
	get viewDateSegments(): { key: string; value: string }[] {
		const segs: { key: string; value: string }[] = [];
		const pushDate = (key: string, raw: any) => {
			if (this.hasViewDate(raw)) {
				segs.push({ key, value: this.formatViewDate(raw) });
			}
		};
		pushDate('Start date', this.item?.StartDate || this.formGroup?.controls?.StartDate?.value);
		pushDate('End date', this.item?.EndDate || this.formGroup?.controls?.EndDate?.value);
		pushDate('Deadline', this.item?.Deadline || this.formGroup?.controls?.Deadline?.value);
		pushDate('Start date plan', this.item?.StartDatePlan || this.formGroup?.controls?.StartDatePlan?.value);
		pushDate('End date plan', this.item?.EndDatePlan || this.formGroup?.controls?.EndDatePlan?.value);
		return segs;
	}

	private rebindStatus(statusCode: any) {
		if (statusCode === null || statusCode === undefined || statusCode === '') {
			return;
		}
		const match = (this.formDataSources.Status || []).find((s) => String(s.Code) === String(statusCode) && !s.disabled);
		if (match) {
			this.formGroup.controls.Status.setValue(match.Code, { emitEvent: false });
		} else {
			this.formGroup.controls.Status.setValue(statusCode, { emitEvent: false });
		}
	}

	/** Keep datetime-local values in local wall time for vi-VN browsers. */
	private normalizeDateControlsForInput() {
		['StartDate', 'EndDate', 'Deadline', 'StartDatePlan', 'EndDatePlan'].forEach((name) => {
			const control = this.formGroup.controls[name];
			if (!control?.value) return;
			const date = new Date(control.value);
			if (isNaN(date.getTime())) return;
			control.setValue(this.formatDateTimeLocal(date), { emitEvent: false });
		});
	}

	private lookupStatus() {
		const code = this.item?.Status;
		const list = this.space?.statusList || [];
		return list.find((s) => s.Code === code) || null;
	}

	private lookupPriority() {
		const code = this.item?.Priority;
		const list = this.formDataSources.Priority || [];
		return list.find((p) => String(p.Code) === String(code)) || null;
	}

	private lookupType() {
		const code = this.item?.Type;
		const list = this.typeList?.length ? this.typeList : this.formDataSources.Type || [];
		return list.find((t) => t.Code === code) || null;
	}

	private normalizeNumberControl(controlName: string) {
		const value = this.formGroup.controls[controlName].value;
		if (value === null || value === undefined || value === '') {
			return;
		}

		const numberValue = Number(value);
		if (!isNaN(numberValue) && numberValue !== value) {
			this.formGroup.controls[controlName].setValue(numberValue, { emitEvent: false });
		}
	}

	private normalizeDataSourceValues() {
		['IDSpace', 'IDParent', 'IDOwner', 'Priority'].forEach((controlName) => this.normalizeNumberControl(controlName));
	}

	getTypeDataSourceByParentTaskType() {
		let parentType = this.parentTask?.Type;
		let notAllowTypes = [];

		switch (parentType) {
			case 'List':
				notAllowTypes = ['Folder'];
				break;
			case 'Backlog':
				notAllowTypes = ['Folder', 'List'];
				break;
			case 'Task':
				notAllowTypes = ['Folder', 'List', 'Backlog', 'Project'];
				break;
			case 'Todo':
				notAllowTypes = ['Folder', 'List', 'Backlog', 'Project', 'Task', 'Todo', 'Milestone'];
				break;
			case 'Milestone':
				notAllowTypes = ['Folder', 'List', 'Backlog', 'Project', 'Task', 'Todo', 'Milestone'];
				break;
		}

		this.formDataSources.Type = this.typeList.filter((d) => !notAllowTypes.includes(d.Code));
	}

	getParentTaskTypeByTaskType(Type) {
		let parentTypes = ['Folder', 'Project', 'List', 'Backlog', 'Task'];

		switch (Type) {
			case 'Project':
				parentTypes = ['Folder', 'Project'];
				break;
			case 'Folder':
				parentTypes = ['Folder', 'Project'];
				break;
			case 'List':
				parentTypes = ['Folder', 'Project'];
				break;
			case 'Backlog':
				parentTypes = ['Folder', 'Project', 'List'];
				break;
			case 'Task':
				parentTypes = ['Folder', 'Project', 'List', 'Backlog'];
				break;
			case 'Todo':
				parentTypes = ['Folder', 'Project', 'List', 'Backlog', 'Task'];
				break;
			case 'Milestone':
				parentTypes = ['Folder', 'Project', 'List', 'Backlog', 'Task'];
				break;
		}
		return parentTypes;
	}

	changeParent() {
		// Keep dirty for explicit Save — no autosave
	}

	changeType() {
		// Keep dirty for explicit Save — no autosave
	}

	private getDateValue(controlName: string): Date | null {
		const value = this.formGroup.controls[controlName].value;
		if (!value) return null;

		const date = new Date(value);
		return isNaN(date.getTime()) ? null : date;
	}

	private getDurationValue(controlName: string): number | null {
		const value = this.formGroup.controls[controlName].value;
		if (value === null || value === undefined || value === '') return null;

		const duration = Number(value);
		return isNaN(duration) ? null : Math.max(duration, 0);
	}

	private formatDateTimeLocal(date: Date): string {
		return date.toLocaleString('sv-SE', { hour12: false }).replace(' ', 'T').slice(0, 16);
	}

	private addDays(date: Date, duration: number): Date {
		const endDate = new Date(date);
		const wholeDays = Math.floor(duration);
		const fractionalDay = duration - wholeDays;
		endDate.setDate(endDate.getDate() + wholeDays);
		endDate.setHours(endDate.getHours() + fractionalDay * 24);
		return endDate;
	}

	private calculateDuration(startDate: Date, endDate: Date): number {
		const duration = (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
		return Number(Math.max(duration, 0).toFixed(4));
	}

	private setDateControl(controlName: string, date: Date) {
		this.formGroup.controls[controlName].setValue(this.formatDateTimeLocal(date));
		this.formGroup.controls[controlName].markAsDirty();
	}

	private setDurationControl(controlName: string, duration: number) {
		this.formGroup.controls[controlName].setValue(duration);
		this.formGroup.controls[controlName].markAsDirty();
	}

	private changeStartDateByDuration(startControl: string, endControl: string, durationControl: string) {
		const startDate = this.getDateValue(startControl);
		if (!startDate) {
			return;
		}

		const duration = this.getDurationValue(durationControl);
		const endDate = this.getDateValue(endControl);

		if (duration !== null) {
			this.setDateControl(endControl, this.addDays(startDate, duration));
		} else if (endDate) {
			if (endDate < startDate) {
				this.setDateControl(endControl, startDate);
				this.setDurationControl(durationControl, 0);
			} else {
				this.setDurationControl(durationControl, this.calculateDuration(startDate, endDate));
			}
		}
	}

	private changeEndDateByStartDate(startControl: string, endControl: string, durationControl: string) {
		const startDate = this.getDateValue(startControl);
		let endDate = this.getDateValue(endControl);

		if (!startDate || !endDate) {
			return;
		}

		if (endDate < startDate) {
			endDate = new Date(startDate);
			this.setDateControl(endControl, endDate);
		}

		this.setDurationControl(durationControl, this.calculateDuration(startDate, endDate));
	}

	private changeDurationByStartDate(startControl: string, endControl: string, durationControl: string) {
		const startDate = this.getDateValue(startControl);
		let duration = this.getDurationValue(durationControl);

		if (duration === null) duration = 0;
		this.setDurationControl(durationControl, duration);

		if (startDate) {
			this.setDateControl(endControl, this.addDays(startDate, duration));
		}
	}

	changeStartDate() {
		this.changeStartDateByDuration('StartDate', 'EndDate', 'Duration');
	}

	changeEndDate() {
		this.changeEndDateByStartDate('StartDate', 'EndDate', 'Duration');
	}

	changeDuration() {
		this.changeDurationByStartDate('StartDate', 'EndDate', 'Duration');
	}

	changeStartDatePlan() {
		this.changeStartDateByDuration('StartDatePlan', 'EndDatePlan', 'DurationPlan');
	}

	changeEndDatePlan() {
		this.changeEndDateByStartDate('StartDatePlan', 'EndDatePlan', 'DurationPlan');
	}

	changeDurationPlan() {
		this.changeDurationByStartDate('StartDatePlan', 'EndDatePlan', 'DurationPlan');
	}

	async saveChange() {
		this.sanitizeRemarkControl();
		try {
			const savedItem: any = await this.saveChange2();
			const raw = this.formGroup.getRawValue();
			Object.assign(this.item, raw, savedItem || {});
			if (this.formDataSources.IDOwner?.selected?.[0]) {
				this.item._Staff = this.formDataSources.IDOwner.selected[0];
			}
			if (this.formDataSources.IDParent?.selected?.[0]) {
				this.parentTask = this.formDataSources.IDParent.selected[0];
			}
			if (this.item?.Id) {
				this.isEditMode = false;
			}
			return savedItem;
		} catch (err) {
			return null;
		}
	}

	get sanitizedRemark() {
		return this.sanitizeRemarkHtml(this.formGroup.controls.Remark.value || this.item?.Remark);
	}

	private sanitizeRemarkControl(markAsDirty = true) {
		const control = this.formGroup.controls.Remark;
		const value = control.value;
		if (value === null || value === undefined || value === '') {
			return;
		}
		const sanitizedValue = this.sanitizeRemarkHtml(value);
		if (value !== sanitizedValue) {
			control.setValue(sanitizedValue, { emitEvent: false });
			if (markAsDirty) {
				control.markAsDirty();
			}
		}
	}

	private sanitizeRemarkHtml(value: any) {
		if (!value) {
			return '';
		}
		return this.sanitizer.sanitize(SecurityContext.HTML, String(value)) || '';
	}

	bindLabel = 'Name';
}
