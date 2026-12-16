import { apiGet, apiPost, apiPostForm } from './apiClient';

const BASE = import.meta.env.BASE_URL || '/iot-toolbox/sandbox-b9/Toolbox/';
const IQS_PROCESS_ENDPOINT = `${BASE}api/iqs/iqsProcessApi.php`;

export function resolveIqsDrawingUrl(fileName) {
  if (!fileName) return '';
  return `${IQS_PROCESS_ENDPOINT}?action=view_drawing&file=${encodeURIComponent(fileName)}`;
}

export function resolveDocCenterUrl(docId) {
  if (!docId) return '';
  return `${BASE}api/documentCenter/view_document.php?id=${encodeURIComponent(docId)}`;
}

export const iqsProcessApi = {
  bootstrap: ({ process = 'SPOT', date, shift = 'DAY', pageNo = 1 } = {}) =>
    apiGet(IQS_PROCESS_ENDPOINT, {
      action: 'bootstrap',
      process,
      date,
      shift,
      page_no: pageNo,
    }),

  getBomParts: (fgItemId) =>
    apiGet(IQS_PROCESS_ENDPOINT, {
      action: 'get_bom_parts',
      fg_item_id: fgItemId,
    }),

  getTemplate: (templateId) =>
    apiGet(IQS_PROCESS_ENDPOINT, {
      action: 'get_template',
      template_id: templateId,
    }),

  saveTemplate: (payload) =>
    apiPost(IQS_PROCESS_ENDPOINT, {
      action: 'save_template',
      ...payload,
    }),

  uploadDrawing: (file, templateId = 0) => {
    const fd = new FormData();
    fd.append('action', 'upload_drawing');
    fd.append('template_id', String(templateId || 0));
    fd.append('drawing', file);
    return apiPostForm(IQS_PROCESS_ENDPOINT, fd);
  },

  getSheet: ({ templateId, date, shift = 'DAY', pageNo = 1 }) =>
    apiGet(IQS_PROCESS_ENDPOINT, {
      action: 'get_sheet',
      template_id: templateId,
      date,
      shift,
      page_no: pageNo,
    }),

  saveSheet: (payload) =>
    apiPost(IQS_PROCESS_ENDPOINT, {
      action: 'save_sheet',
      ...payload,
    }),

  resetSheet: ({ templateId, date, shift = 'DAY', pageNo = 1 }) =>
    apiPost(IQS_PROCESS_ENDPOINT, {
      action: 'reset_sheet',
      template_id: templateId,
      date,
      shift,
      page_no: pageNo,
    }),

  getStats: ({ process = 'SPOT', templateId = 0, from = '', to = '' } = {}) =>
    apiGet(IQS_PROCESS_ENDPOINT, {
      action: 'get_stats',
      process,
      template_id: templateId,
      from,
      to,
    }),
};
