import axios from 'axios';

const API_URL = () => `${import.meta.env.BASE_URL}api/ai/knowledgeCenterApi.php`;

export const aiKnowledgeApi = {
  list: async ({ status = 'ALL', category = 'ALL', q = '' } = {}) => {
    const res = await axios.get(API_URL(), {
      params: { action: 'list', status, category, q },
      withCredentials: true,
    });
    return res.data;
  },

  detail: async (docId) => {
    const res = await axios.get(API_URL(), {
      params: { action: 'detail', doc_id: docId },
      withCredentials: true,
    });
    return res.data;
  },

  fetchRawFile: async (docId) => {
    const res = await axios.get(API_URL(), {
      params: { action: 'raw_file', doc_id: docId },
      responseType: 'arraybuffer',
      withCredentials: true,
    });
    return res.data;
  },

  ocrPage: async (imageBlob, filename = 'page.jpg') => {
    const formData = new FormData();
    formData.append('image', imageBlob, filename);
    const res = await axios.post(`${API_URL()}?action=ocr_page`, formData, {
      withCredentials: true,
    });
    return res.data;
  },

  upload: async ({ file, title, category, revision, accessScope, manualMarkdown }) => {
    const formData = new FormData();
    formData.append('action', 'upload');
    formData.append('title', title || '');
    formData.append('category', category || 'GENERAL');
    formData.append('revision', revision || 'Rev.1');
    formData.append('access_scope', accessScope || 'ALL_STAFF');
    formData.append('manual_markdown', manualMarkdown || '');
    if (file) {
      formData.append('file', file);
    }
    const res = await axios.post(`${API_URL()}?action=upload`, formData, {
      withCredentials: true,
    });
    return res.data;
  },

  approveAndIndex: async (payload) => {
    const res = await axios.post(`${API_URL()}?action=approve_and_index`, payload, {
      headers: { 'Content-Type': 'application/json' },
      withCredentials: true,
    });
    return res.data;
  },

  reject: async ({ doc_id, review_note }) => {
    const res = await axios.post(`${API_URL()}?action=reject`, { doc_id, review_note }, {
      headers: { 'Content-Type': 'application/json' },
      withCredentials: true,
    });
    return res.data;
  },

  deactivate: async ({ doc_id, review_note }) => {
    const res = await axios.post(`${API_URL()}?action=deactivate`, { doc_id, review_note }, {
      headers: { 'Content-Type': 'application/json' },
      withCredentials: true,
    });
    return res.data;
  },

  aiCleanup: async (markdown) => {
    const res = await axios.post(`${API_URL()}?action=ai_cleanup`, { markdown }, {
      headers: { 'Content-Type': 'application/json' },
      withCredentials: true,
      timeout: 95000,
    });
    return res.data;
  },

  saveDraft: async (payload) => {
    const res = await axios.post(`${API_URL()}?action=save_draft`, payload, {
      headers: { 'Content-Type': 'application/json' },
      withCredentials: true,
    });
    return res.data;
  },

  deleteDoc: async (doc_id) => {
    const res = await axios.post(`${API_URL()}?action=delete_doc`, { doc_id }, {
      headers: { 'Content-Type': 'application/json' },
      withCredentials: true,
    });
    return res.data;
  },
};
