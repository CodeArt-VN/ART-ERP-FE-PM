import { Injectable } from '@angular/core';
import { PM_TaskLinkProvider } from 'src/app/services/static/services.service';

@Injectable({ providedIn: 'root' })
export class PM_TaskLinkService extends PM_TaskLinkProvider {
	autoCalculateLink(obj: any) {
		return this.commonService.connect('POST', 'PM/TaskLink/AutoCalculateLink', obj).toPromise();
	}
}
