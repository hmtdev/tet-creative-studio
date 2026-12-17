function extractRawErrorMessage(err: unknown): string {
  if (!(err instanceof Error)) return String(err ?? '');
  const raw = err.message ?? '';
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsed = JSON.parse(raw) as { error?: unknown };
      if (typeof parsed.error === 'string') return parsed.error;
    } catch {
      // fall back to raw message
    }
  }
  return raw;
}

export function formatFirestoreError(err: unknown, fallback: string, vi: boolean): string {
  const raw = extractRawErrorMessage(err);
  const lower = raw.toLowerCase();

  if (lower.includes('quota exceeded') || lower.includes('resource-exhausted')) {
    return vi
      ? 'Hệ thống tạm chạm giới hạn lưu trữ trong ngày. Vui lòng thử lại vào ngày mai.'
      : 'Daily database quota exceeded. Please try again tomorrow.';
  }
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return vi
      ? 'Không có quyền thực hiện thao tác này. Hãy kiểm tra tài khoản Admin hoặc đăng nhập lại.'
      : 'Permission denied. Please verify your Admin account or sign in again.';
  }
  if (lower.includes('not-found') || lower.includes('no document to update')) {
    return vi
      ? 'Dữ liệu không còn tồn tại (có thể đã bị xóa). Hãy bấm Làm mới.'
      : 'This item no longer exists (it may have been deleted). Please refresh.';
  }
  if (lower.includes('unavailable') || lower.includes('network') || lower.includes('offline')) {
    return vi
      ? 'Mất kết nối tới máy chủ dữ liệu. Kiểm tra mạng và thử lại.'
      : 'Unable to reach the database. Check your connection and retry.';
  }
  if (lower.includes('deadline-exceeded')) {
    return vi
      ? 'Kết nối quá lâu. Vui lòng thử lại.'
      : 'Request timed out. Please try again.';
  }
  return fallback;
}

export function formatAuthError(err: unknown, vi: boolean): string | null {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
      ? err.code
      : '';
  const msg = err instanceof Error ? err.message : '';
  const combined = `${code} ${msg}`;

  if (
    combined.includes('auth/popup-closed-by-user') ||
    combined.includes('auth/cancelled-popup-request')
  ) {
    return null;
  }
  if (combined.includes('auth/unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return vi
      ? `Tên miền "${host}" chưa được cấp phép đăng nhập Google. Vào Firebase Console → Authentication → Settings → Authorized domains và thêm "${host}".`
      : `Domain "${host}" is not authorized for Google sign-in. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (combined.includes('auth/popup-blocked')) {
    return vi
      ? 'Trình duyệt đang chặn cửa sổ đăng nhập Google. Hãy cho phép popup rồi thử lại.'
      : 'Your browser blocked the Google sign-in popup. Allow popups and try again.';
  }
  if (combined.includes('auth/operation-not-allowed')) {
    return vi
      ? 'Đăng nhập Google chưa được bật trong Firebase Authentication.'
      : 'Google sign-in is not enabled in Firebase Authentication.';
  }
  if (combined.includes('auth/network-request-failed')) {
    return vi
      ? 'Lỗi kết nối mạng khi đăng nhập Google. Vui lòng thử lại.'
      : 'Network error while signing in with Google. Please try again.';
  }

  return vi
    ? `Đăng nhập Google không thành công${code ? ` (${code})` : ''}. Vui lòng thử lại.`
    : `Google sign-in failed${code ? ` (${code})` : ''}. Please try again.`;
}
