import { apiGet, apiPost, request } from './apiClient';

const BASE_URL = 'api/documentCenter/documentCenterAPI.php';
const VIEW_URL = 'api/documentCenter/view_document.php';

export const documentCenterApi = {
  /**
   * Fetch documents and folders
   */
  getDocuments: async (page = 1, limit = 30, search = '', folderPath = '', sortBy = 'newest', includeObsolete = false) => {
    return await apiGet(BASE_URL, {
      action: 'get_documents',
      page,
      limit,
      search,
      folderPath,
      sortBy,
      includeObsolete: includeObsolete ? 1 : 0,
    });
  },

  /**
   * Check batch filename matches against active documents in target folder
   */
  checkUploadMatches: async (category, fileNames = []) => {
    return await apiPost(BASE_URL, {
      action: 'check_upload_matches',
      category,
      file_names: fileNames,
    });
  },

  /**
   * Fetch full revision history for a document group
   */
  getVersions: async (documentId) => {
    return await apiGet(BASE_URL, {
      action: 'get_versions',
      document_id: documentId,
    });
  },

  /**
   * Archive an old/superseded document as OBSOLETE without deleting it
   */
  archiveObsolete: async ({ document_id, target_active_doc_id = null, revision_note = '' }) => {
    return await apiPost(BASE_URL, {
      action: 'archive_obsolete',
      document_id,
      target_active_doc_id,
      revision_note,
    });
  },

  /**
   * Restore an obsolete document version back to ACTIVE
   */
  restoreVersion: async (documentId) => {
    return await apiPost(BASE_URL, {
      action: 'restore_version',
      document_id: documentId,
    });
  },

  /**
   * Get complete hierarchical folder list for pickers
   */
  getFolderTree: async () => {
    return await apiGet(BASE_URL, { action: 'get_folder_tree' });
  },

  /**
   * Create a new folder
   */
  createFolder: async (folderName, parentPath = '') => {
    return await apiPost(BASE_URL, {
      action: 'create_folder',
      folder_name: folderName,
      parent_path: parentPath,
    });
  },

  /**
   * Upload a new document file (FormData)
   */
  uploadDocument: async (formData) => {
    if (!formData.has('action')) {
      formData.append('action', 'upload');
    }
    return await request({
      method: 'post',
      url: BASE_URL,
      data: formData,
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  /**
   * Revise an existing document with a new file version (FormData)
   */
  reviseDocument: async (formData) => {
    if (!formData.has('action')) {
      formData.append('action', 'revise');
    }
    return await request({
      method: 'post',
      url: BASE_URL,
      data: formData,
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  /**
   * Rename a document or folder
   */
  renameItem: async ({ id, item_type, old_name, new_name, category }) => {
    return await apiPost(BASE_URL, {
      action: 'rename',
      id,
      item_type,
      old_name,
      new_name,
      category,
    });
  },

  /**
   * Move document or update description
   */
  updateDocument: async ({ document_id, category, description }) => {
    return await apiPost(BASE_URL, {
      action: 'update',
      document_id,
      category,
      description,
    });
  },

  /**
   * Delete documents / folders with password verification
   */
  deleteDocuments: async (docIds, password) => {
    return await apiPost(BASE_URL, {
      action: 'delete',
      docIds,
      password,
    });
  },

  /**
   * Helper to build safe document view / stream URL
   */
  getViewUrl: (id, download = false) => {
    return `${VIEW_URL}?id=${id}${download ? '&download=1' : ''}`;
  },
};
