/**
 * Google Apps Script Web App Bridge for Worship Diary
 * Deploy as:
 *   Execute as: Me (admin11008@gmail.com)
 *   Who has access: Anyone
 *
 * Folders managed inside admin11008@gmail.com Google Drive:
 *   Worship Diary/
 *     ├── Docs/     (formatted Worship Diary Google Docs with 0.3" margins/borders)
 *     ├── Uploads/  (unlimited-size Sermon Audio & media uploads via resumable session)
 *     └── Postes/   (one Google Doc per Home Post)
 */

const ROOT_FOLDER_NAME = 'Worship Diary';
const DOCS_FOLDER_NAME = 'Docs';
const UPLOADS_FOLDER_NAME = 'Uploads';
const POSTES_FOLDER_NAME = 'Postes';
const MARGIN_03_IN_PT = 21.6; // 0.3 inches * 72 pt/inch

function getOrCreateSubfolder(parent, name) {
  const iter = parent.getFoldersByName(name);
  if (iter.hasNext()) {
    return iter.next();
  }
  return parent.createFolder(name);
}

function getTargetFolders() {
  const rootIter = DriveApp.getFoldersByName(ROOT_FOLDER_NAME);
  const rootFolder = rootIter.hasNext()
    ? rootIter.next()
    : DriveApp.createFolder(ROOT_FOLDER_NAME);
  const docsFolder = getOrCreateSubfolder(rootFolder, DOCS_FOLDER_NAME);
  const uploadsFolder = getOrCreateSubfolder(rootFolder, UPLOADS_FOLDER_NAME);
  const postesFolder = getOrCreateSubfolder(rootFolder, POSTES_FOLDER_NAME);
  return { rootFolder, docsFolder, uploadsFolder, postesFolder };
}

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function safeStr(val) {
  return val == null ? '' : String(val).trim();
}

function saveEntryAsGoogleDoc(payload) {
  const entry = payload.entry || {};
  const existingDocId = safeStr(payload.existingDocId);
  const { docsFolder } = getTargetFolders();

  const datePart = safeStr(entry.date) || 'Undated';
  const classPart = safeStr(entry.classification) || 'Worship';
  const titlePart = safeStr(entry.sermonTitle) || safeStr(entry.writer) || 'Entry';
  const docTitle = `${datePart} - ${classPart} - ${titlePart}`.slice(0, 120);

  let doc;
  if (existingDocId) {
    try {
      doc = DocumentApp.openById(existingDocId);
      doc.setName(docTitle);
    } catch (e) {
      doc = null;
    }
  }

  if (!doc) {
    doc = DocumentApp.create(docTitle);
    const file = DriveApp.getFileById(doc.getId());
    docsFolder.addFile(file);
    DriveApp.getRootFolder().removeFile(file);
  }

  const body = doc.getBody();
  body.clear();
  body.setMarginTop(MARGIN_03_IN_PT);
  body.setMarginBottom(MARGIN_03_IN_PT);
  body.setMarginLeft(MARGIN_03_IN_PT);
  body.setMarginRight(MARGIN_03_IN_PT);

  const heading = body.appendParagraph('WORSHIP DIARY');
  heading.setHeading(DocumentApp.ParagraphHeading.HEADING1);
  heading.setAlignment(DocumentApp.HorizontalAlignment.CENTER);

  const sub = body.appendParagraph(
    `${classPart}  |  ${datePart}${
      payload.ownerEmail ? `  |  ${payload.ownerEmail}` : ''
    }`
  );
  sub.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
  body.appendParagraph('');

  const prepSongs = Array.isArray(entry.preparationSongs)
    ? entry.preparationSongs.filter(Boolean).join(', ')
    : '';

  const rows = [
    ['Writer', safeStr(entry.writer)],
    ['Presider', safeStr(entry.presider)],
    ['Overseer / Worship Leader', safeStr(entry.overseer)],
    ['Worship Classification', classPart],
    ['Date', datePart],
    ['Preparation Songs', prepSongs],
    ['Standing Song / Prayer', `${safeStr(entry.standingSong)}  |  ${safeStr(entry.standingPrayer)}`],
    ['Thanks Song / Prayer', `${safeStr(entry.thanksSong)}  |  ${safeStr(entry.thanksPrayer)}`],
    ['Choir Song / Manager', `${safeStr(entry.choirSong)}  |  ${safeStr(entry.manager)}`],
    ['Members List', safeStr(entry.membersList)],
    ['Sermon Title', safeStr(entry.sermonTitle)],
    ['Sermon Content', safeStr(entry.sermonContent)],
    ['Closing Song / Closing Prayer', `${safeStr(entry.closingSong)}  |  ${safeStr(entry.closingPrayer)}`],
    ['Announcement', safeStr(entry.announcement)],
  ];

  const table = body.appendTable(rows);
  table.setBorderColor('#b5a998');
  table.setBorderWidth(0.3);

  for (let i = 0; i < table.getNumRows(); i++) {
    const row = table.getRow(i);
    const labelCell = row.getCell(0);
    labelCell.setWidth(170);
    labelCell.setBackgroundColor('#faf6f0');
    labelCell.getChild(0).asParagraph().editAsText().setBold(true);
  }

  const files = Array.isArray(entry.sermonFiles) ? entry.sermonFiles : [];
  if (files.length > 0) {
    body.appendParagraph('');
    const attachHead = body.appendParagraph('Attached Sermon Audio / Files');
    attachHead.setHeading(DocumentApp.ParagraphHeading.HEADING3);
    files.forEach((f) => {
      body.appendListItem(`${safeStr(f.name)} (${Number(f.size || 0)} bytes)`);
    });
  }

  doc.saveAndClose();
  return { ok: true, docId: doc.getId() };
}

function savePostAsGoogleDoc(payload) {
  const post = payload.post || {};
  const existingDocId = safeStr(payload.existingDocId);
  const { postesFolder } = getTargetFolders();

  const datePart = safeStr(post.date) || 'Undated';
  const timePart = safeStr(post.time) || '';
  const titlePart = safeStr(post.title) || 'Untitled Post';
  const docTitle = `${datePart}${timePart ? ' ' + timePart : ''} - ${titlePart}`.slice(0, 120);

  let doc;
  if (existingDocId) {
    try {
      doc = DocumentApp.openById(existingDocId);
      doc.setName(docTitle);
    } catch (e) {
      doc = null;
    }
  }

  if (!doc) {
    doc = DocumentApp.create(docTitle);
    const file = DriveApp.getFileById(doc.getId());
    postesFolder.addFile(file);
    DriveApp.getRootFolder().removeFile(file);
  }

  const body = doc.getBody();
  body.clear();
  body.setMarginTop(MARGIN_03_IN_PT);
  body.setMarginBottom(MARGIN_03_IN_PT);
  body.setMarginLeft(MARGIN_03_IN_PT);
  body.setMarginRight(MARGIN_03_IN_PT);

  const heading = body.appendParagraph(titlePart);
  heading.setHeading(DocumentApp.ParagraphHeading.HEADING1);

  const meta = body.appendParagraph(
    `Date: ${datePart}${timePart ? '   |   Time: ' + timePart : ''}   |   Visibility: ${
      post.visible === false ? 'Hidden' : 'Shown'
    }`
  );
  meta.editAsText().setItalic(true);

  if (safeStr(post.imageUrl)) {
    body.appendParagraph(`Image: ${safeStr(post.imageUrl)}`);
  }

  body.appendParagraph('');
  const contentPara = body.appendParagraph(safeStr(post.content));
  contentPara.setLineSpacing(1.4);

  const embeds = Array.isArray(post.embedUrls) ? post.embedUrls : [];
  if (embeds.length > 0) {
    body.appendParagraph('');
    const embHead = body.appendParagraph('Embedded Links');
    embHead.setHeading(DocumentApp.ParagraphHeading.HEADING3);
    embeds.forEach((u) => {
      body.appendListItem(safeStr(u));
    });
  }

  doc.saveAndClose();
  return { ok: true, docId: doc.getId() };
}

function initResumableUpload(payload) {
  const { uploadsFolder } = getTargetFolders();
  const fileName = safeStr(payload.fileName) || `upload-${Date.now()}`;
  const mimeType = safeStr(payload.mimeType) || 'application/octet-stream';
  const fileSize = Number(payload.fileSize || 0);
  const origin = safeStr(payload.origin);

  const metadata = {
    name: fileName,
    mimeType: mimeType,
    parents: [uploadsFolder.getId()],
  };

  const headers = {
    Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
    'X-Upload-Content-Type': mimeType,
    'X-Upload-Content-Length': String(fileSize),
  };
  if (origin) {
    headers['Origin'] = origin;
  }

  const res = UrlFetchApp.fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size',
    {
      method: 'post',
      contentType: 'application/json; charset=UTF-8',
      headers: headers,
      payload: JSON.stringify(metadata),
      muteHttpExceptions: true,
    }
  );

  const code = res.getResponseCode();
  if (code < 200 || code >= 300) {
    return {
      ok: false,
      error: `Drive upload init failed (${code}): ${res.getContentText()}`,
    };
  }

  const allHeaders = res.getAllHeaders();
  const sessionUri = allHeaders['Location'] || allHeaders['location'];
  if (!sessionUri) {
    return { ok: false, error: 'Missing Location header from Drive API.' };
  }

  return { ok: true, sessionUri: sessionUri };
}

function makeFilePublicForDisplay(payload) {
  const fileId = safeStr(payload.fileId);
  if (!fileId) return { ok: false, error: 'Missing fileId' };
  const file = DriveApp.getFileById(fileId);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return {
    ok: true,
    imageUrl: `https://lh3.googleusercontent.com/d/${fileId}`,
  };
}

function trashDriveDoc(payload) {
  const docId = safeStr(payload.docId);
  if (!docId) return { ok: true };
  try {
    DriveApp.getFileById(docId).setTrashed(true);
  } catch (e) {
    // Ignore if already deleted
  }
  return { ok: true };
}

function getFileMedia(payload) {
  const fileId = safeStr(payload.fileId);
  if (!fileId) return { ok: false, error: 'Missing fileId' };

  const file = DriveApp.getFileById(fileId);
  const size = file.getSize();
  const mimeType = file.getMimeType() || 'application/octet-stream';

  // Return inline base64 up to 24 MB so browser plays/opens via local blob URL without exposing Drive
  if (size <= 24 * 1024 * 1024) {
    const bytes = file.getBlob().getBytes();
    const base64 = Utilities.base64Encode(bytes);
    return {
      ok: true,
      mode: 'data',
      mimeType: mimeType,
      name: file.getName(),
      base64: base64,
    };
  }

  // Larger files use embedded player/preview inside app
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return {
    ok: true,
    mode: 'embed',
    mimeType: mimeType,
    name: file.getName(),
    previewUrl: `https://drive.google.com/file/d/${fileId}/preview`,
    downloadUrl: `https://drive.google.com/uc?export=download&id=${fileId}`,
  };
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const data = JSON.parse(raw);

    if (data.action === 'saveDoc') {
      return jsonResponse(saveEntryAsGoogleDoc(data));
    }
    if (data.action === 'savePostDoc') {
      return jsonResponse(savePostAsGoogleDoc(data));
    }
    if (data.action === 'initUpload') {
      return jsonResponse(initResumableUpload(data));
    }
    if (data.action === 'makePublicImage') {
      return jsonResponse(makeFilePublicForDisplay(data));
    }
    if (data.action === 'getFileMedia') {
      return jsonResponse(getFileMedia(data));
    }
    if (data.action === 'trashDoc') {
      return jsonResponse(trashDriveDoc(data));
    }
    if (data.action === 'ping') {
      getTargetFolders();
      return jsonResponse({ ok: true });
    }
    return jsonResponse({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doGet() {
  return jsonResponse({ ok: true, service: 'Worship Diary Drive Bridge' });
}
