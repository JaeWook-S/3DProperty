import {completeEntry, failEntry} from '../../../src/entry-state.js';
import {viewerBaseForPage} from '../../../src/property/service-endpoints.js';
import './style.css';
import { createMapService } from './map-service.js';
const $ = id => document.getElementById(id);
const viewerBase = viewerBaseForPage(location.href, import.meta.env.VITE_VIEWER_BASE_URL).href;
const homeURL=new URL(viewerBase);homeURL.searchParams.set('studio','1');
document.querySelector('.brand').href = homeURL.href;
const homeNav=document.createElement('nav');homeNav.setAttribute('aria-label','주요 메뉴');homeNav.className='service-home-nav site-nav';
for(const [label,tours] of [['홈',false],['집들이',true]]){const link=document.createElement('a'),url=new URL(homeURL);if(tours)url.searchParams.set('tours','all');link.href=url.href;link.textContent=label;homeNav.append(link);}
document.querySelector('.site-header').append(homeNav);

const mapService=createMapService({host:$('map-service'),viewerBase});
const initialQuery=new URLSearchParams(location.search).get('query');
mapService.ready.then(() => {
  completeEntry();
  if (initialQuery) {
    const input = $('place-query');
    input.value = initialQuery;
    $('place-search').requestSubmit();
  }
}).catch(failEntry);
