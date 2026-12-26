import { NgModule } from '@angular/core';
import { IonicStandaloneModule } from '@app/ionic-standalone';
import { CommonModule } from '@angular/common';
import { ShareModule } from 'src/app/share.module';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { GanttComponent } from './gantt/gantt.component';
import { BoardComponent } from './board/board.component';
import { DragDropModule, CdkDropListGroup, CdkDropList, CdkDrag } from '@angular/cdk/drag-drop';
import { CdkScrollable } from '@angular/cdk/scrolling';

@NgModule({
	imports: [IonicStandaloneModule, CommonModule, ShareModule, FormsModule, ReactiveFormsModule, CdkDropListGroup, CdkDropList, CdkDrag, CdkScrollable, DragDropModule],
	declarations: [GanttComponent, BoardComponent],
	exports: [GanttComponent, BoardComponent],
})
export class TaskComponentsModule {}
