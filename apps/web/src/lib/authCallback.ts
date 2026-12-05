import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@planner/shared/types';
import { authErrorMessage } from './authMessages.js';

type CallbackAuth = Pick<SupabaseClient['auth'], 'exchangeCodeForSession'>;

/** One exchange per page, including React StrictMode's effect replay. */
export function createCallbackCompleter() {
  let pending: Promise<void> | undefined;
  return (href: string, getAuth: () => CallbackAuth): Promise<void> => {
    return pending ??= (async () => {
      const url = new URL(href);
      const hash = new URLSearchParams(url.hash.slice(1));
      const error = url.searchParams.get('error') || hash.get('error');
      if (error) {
        if (error === 'access_denied') throw new AppError('Bạn đã hủy đăng nhập. Bạn có thể thử lại khi sẵn sàng.');
        // Never render error_description from a third-party URL.
        throw new AppError(authErrorMessage({ code: url.searchParams.get('error_code') || hash.get('error_code') }, 'google'));
      }
      const code = url.searchParams.get('code');
      if (!code || code.length > 4096) throw new AppError('Liên kết đăng nhập không hợp lệ hoặc đã hết hạn. Hãy bắt đầu lại.');
      const flowId = url.searchParams.get('sb_flow_id');
      const { data, error: exchangeError } = await getAuth().exchangeCodeForSession(code, flowId ? { flowId } : undefined);
      if (exchangeError) throw new AppError(authErrorMessage(exchangeError, 'google'));
      if (!data.session) throw new AppError('Không thể hoàn tất đăng nhập. Hãy bắt đầu lại trên cùng trình duyệt.');
    })();
  };
}

export const completeAuthCallback = createCallbackCompleter();
