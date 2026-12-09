import { Injectable } from '@angular/core';
import { PM_TaskProvider } from 'src/app/services/static/services.service';

@Injectable({ providedIn: 'root' })
export class PM_TaskService extends PM_TaskProvider {
	getAllTaskInProject(projectId: number) {
		return this.runAction('GET', 'getAllTaskInProject/' + projectId);
	}

	putSort(obj: any) {
		return this.commonService.connect('PUT', 'PM/Task/putSort', obj).toPromise();
	}
}