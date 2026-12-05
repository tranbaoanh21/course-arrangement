import { createClient, type SupabaseClient, type User as AuthUser } from '@supabase/supabase-js';
import { AppError, type User } from '@planner/shared/types';
import { isPrivilegedKey } from '@planner/shared/keys';
let client: SupabaseClient | undefined;
export function getSupabase(): SupabaseClient {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new AppError('Dịch vụ đăng nhập chưa sẵn sàng. Vui lòng thử lại sau.', 503);
  if (isPrivilegedKey(key)) throw new AppError('Không được dùng Supabase secret/service_role key trên trình duyệt.', 503);
  // The dedicated callback page exchanges the single-use code exactly once.
  return client ??= createClient(url, key, { auth: { flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true } });
}
export function toAppUser(user: AuthUser): User {
  return { id: user.id, email: user.email ?? '', fullName: String(user.user_metadata.full_name || user.user_metadata.name || user.email?.split('@')[0] || 'Sinh viên') };
}
