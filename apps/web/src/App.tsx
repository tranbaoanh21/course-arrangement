import { usePreferences } from './lib/PreferencesProvider.js';
import { useEffect, useState } from "react";
import { ArrowUpRight, BookOpen, CalendarRange, CircleHelp, LogOut, Menu, X } from "lucide-react";
import { api, isDemo, isGoogleAuthEnabled } from "./api.js";
import AuthScreen from "./components/AuthScreen.js";
import Brand from "./components/Brand.js";
import CourseDialog from "./components/CourseDialog.js";
import CourseList from "./components/CourseList.js";
import ConfirmDialog from "./components/ConfirmDialog.js";
import HcmutImportDialog from "./components/HcmutImportDialog.js";
import Planner from "./components/Planner.js";
import SavedSchedules from "./components/SavedSchedules.js";
import SemesterPicker from "./components/SemesterPicker.js";
import AppearanceControls from './components/AppearanceControls.js';
import { sortSemesters } from "./utils/semester.js";
import type { Course, SavedSchedule, Semester, User } from '@planner/shared/types';
import { errorMessage } from '@planner/shared/types';
import type { CourseInput, ImportInput, ScheduleInput, SignupInput } from '@planner/shared/validation';
import { getSupabase, toAppUser } from './lib/supabase.js';

function WorkspaceSkeleton({ semester }: { semester: string }) {
  const { t } = usePreferences();
  return (
    <div role="status" className="content-panel overflow-hidden">
      <span className="sr-only">{t("Đang tải dữ liệu")}{" "}{semester}…</span>
      <div className="border-b border-slate-200 px-5 py-5 sm:px-7" aria-hidden="true">
        <div className="skeleton h-7 w-56" />
        <div className="skeleton mt-3 h-4 w-80 max-w-full" />
      </div>
      <div className="divide-y divide-slate-200" aria-hidden="true">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="flex items-center gap-4 px-5 py-5 sm:px-7">
            <div className="skeleton size-8" />
            <div className="skeleton h-4 w-16" />
            <div className="skeleton h-4 w-48 max-w-[50%]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const { t } = usePreferences();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [courses, setCourses] = useState<Course[]>([]);
  const [schedules, setSchedules] = useState<SavedSchedule[]>([]);
  const [activePage, setActivePage] = useState(isDemo ? "planner" : "courses");
  const [semester, setSemester] = useState(isDemo ? "HK262" : '');
  const [semesters, setSemesters] = useState<Semester[]>(isDemo ? [{ name: "HK262" }] : []);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [coursesVersion, setCoursesVersion] = useState(0);
  const [dialog, setDialog] = useState<{ open: boolean; course: Course | null }>({ open: false, course: null });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [globalError, setGlobalError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<({ type: 'course'; item: Course } | { type: 'schedule'; item: SavedSchedule }) | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    if (isDemo && new URLSearchParams(window.location.search).get("screen") === "login") {
      setUser(null);
      return undefined;
    }
    let cancelled = false;
    api
      .me()
      .then(({ user: currentUser }) => {
        if (!cancelled) setUser(currentUser);
      })
      .catch(() => { if (!cancelled) setUser(null); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    api.getSemesters().then((result) => {
      if (cancelled) return;
      const available = sortSemesters(result.semesters);
      setSemesters(available);
      setSemester((current) => available.some((item) => item.name === current) ? current : available[0]?.name || '');
    }).catch((error: unknown) => { if (!cancelled) setGlobalError(errorMessage(error)); });
    return () => { cancelled = true; };
  }, [user?.id]);

  useEffect(() => {
    if (!user || !semester) return undefined;
    let cancelled = false;
    setWorkspaceLoading(true);
    setCourses([]);
    setSchedules([]);
    setGlobalError("");
    Promise.all([api.getCourses(semester), api.getSchedules(semester)])
      .then(([courseResult, scheduleResult]) => {
        if (cancelled) return;
        setCourses(courseResult.courses);
        setSchedules(scheduleResult.schedules);
      })
      .catch((error: unknown) => { if (!cancelled) setGlobalError(errorMessage(error)); })
      .finally(() => { if (!cancelled) setWorkspaceLoading(false); });
    return () => { cancelled = true; };
  }, [user?.id, semester]);

  async function loadCourses() {
    const result = await api.getCourses(semester);
    setCourses(result.courses);
    setCoursesVersion((current) => current + 1);
    return result.courses;
  }

  useEffect(() => {
    if (isDemo || !import.meta.env.VITE_SUPABASE_URL) return;
    const { data: { subscription } } = getSupabase().auth.onAuthStateChange((_event, session) => {
      setUser(session ? toAppUser(session.user) : null);
      if (!session) clearWorkspace();
    });
    return () => subscription.unsubscribe();
  }, []);

  async function authenticate(mode: string, form: SignupInput) {
    const result =
      mode === "login"
        ? await api.login({ email: form.email, password: form.password })
        : await api.signup(form);
    if (result.user) setUser(result.user);
    return result.message;
  }

  async function logout() {
    try {
      await api.logout();
      setUser(null);
      clearWorkspace();
    } catch (error) {
      setGlobalError(errorMessage(error));
    }
  }

  function clearWorkspace() {
    setCourses([]);
    setSchedules([]);
    setSemester('');
    setSemesters([]);
    setWorkspaceLoading(false);
    setDialog({ open: false, course: null });
    setImportOpen(false);
    setPendingDelete(null);
  }

  async function createSemester(name: string) {
    const result = await api.createSemester(name);
    setSemesters((current) => sortSemesters([...current, result.semester]));
    setSemester(result.semester.name);
  }

  function changeSemester(name: string) {
    setDialog({ open: false, course: null });
    setImportOpen(false);
    setPendingDelete(null);
    setSemester(name);
  }

  async function saveCourse(input: CourseInput) {
    if (dialog.course) await api.updateCourse(dialog.course.id, input);
    else await api.createCourse(input);
    await loadCourses();
  }

  async function importCourses(input: ImportInput) {
    const result = await api.importCourses(input);
    setCourses(result.courses);
    setCoursesVersion((current) => current + 1);
    return result.summary;
  }

  function requestDelete(type: 'course' | 'schedule', item: Course | SavedSchedule) {
    setDeleteError("");
    if (type === 'course' && 'code' in item) setPendingDelete({ type, item });
    else if (type === 'schedule' && 'mode' in item) setPendingDelete({ type, item });
  }

  function closeDeleteDialog() {
    if (deleteLoading) return;
    setPendingDelete(null);
    setDeleteError("");
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleteLoading(true);
    setDeleteError("");
    try {
      if (pendingDelete.type === "course") {
        await api.deleteCourse(pendingDelete.item.id);
        await loadCourses();
        const result = await api.getSchedules(semester);
        setSchedules(result.schedules);
      } else {
        await api.deleteSchedule(pendingDelete.item.id);
        setSchedules((current) =>
          current.filter((item) => item.id !== pendingDelete.item.id),
        );
      }
      setPendingDelete(null);
    } catch (error) {
      setDeleteError(errorMessage(error));
    } finally {
      setDeleteLoading(false);
    }
  }

  function openPage(page: string) {
    setActivePage(page);
    setMobileNavOpen(false);
    setGlobalError("");
  }

  async function saveSchedule(input: Omit<ScheduleInput, 'semester'>) {
    await api.saveSchedule({ ...input, semester });
    const result = await api.getSchedules(semester);
    setSchedules(result.schedules);
  }

  async function renameSchedule(id: number, name: string) {
    const { schedule } = await api.renameSchedule(id, name);
    setSchedules((current) => current.map((item) => item.id === schedule.id ? { ...item, name: schedule.name } : item));
  }

  if (user === undefined) {
    return (
      <div className="grid min-h-screen place-items-center bg-paper">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <span className="size-4 animate-spin rounded-full border-2 border-slate-300 border-t-brand" />{" "}{t("Đang mở HCMUT Planner…")}{" "}</div>
      </div>
    );
  }

  if (!user) return <AuthScreen onAuthenticate={authenticate} preview={isDemo} onGoogleAuthenticate={isGoogleAuthEnabled ? async () => { const result = await api.googleLogin(); if (result.user) setUser(result.user); } : undefined} />;

  const navItems = [
    { id: "courses", label: t("Môn học"), icon: BookOpen },
    { id: "planner", label: t("Xếp lịch"), icon: CalendarRange },
    { id: "saved", label: t("Lịch đã lưu"), icon: CalendarRange },
  ];

  return (
    <div className="min-h-screen bg-paper text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-4 px-4 sm:gap-6 sm:px-6">
          <Brand />

          <nav
            className="hidden h-full items-center gap-1 lg:flex"
            aria-label={t("Điều hướng chính")}
          >
            {navItems.map(({ id, label }) => (
              <button
                key={id}
                className={`top-nav-item ${activePage === id ? "active" : ""}`}
                aria-current={activePage === id ? "page" : undefined}
                onClick={() => openPage(id)}
              >
                {label}
              </button>
            ))}
            <a className="top-nav-item gap-1.5 whitespace-nowrap" href={isDemo ? '/huong-dan?demo=1' : '/huong-dan'}>{t("Hướng dẫn sử dụng")}{" "}<ArrowUpRight size={14} className="shrink-0" aria-hidden="true" />
            </a>
          </nav>

          <div className="ml-auto hidden items-center gap-3 lg:flex">
            <AppearanceControls />
            <div className="hidden text-right xl:block">
              <p className="max-w-44 truncate text-sm font-semibold text-slate-900">
                {user.fullName}
              </p>
              <p className="max-w-44 truncate text-xs text-slate-500">
                {user.email}
              </p>
            </div>
            <button
              className="icon-button"
              onClick={logout}
              aria-label={t("Đăng xuất")}
              title={t("Đăng xuất")}
            >
              <LogOut size={18} />
            </button>
          </div>

          <button
            className="icon-button ml-auto lg:hidden"
            onClick={() => setMobileNavOpen(!mobileNavOpen)}
            aria-label={t(mobileNavOpen ? "Đóng menu" : "Mở menu")}
            aria-expanded={mobileNavOpen}
            aria-controls="mobile-navigation"
          >
            {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {mobileNavOpen && (
          <nav id="mobile-navigation" aria-label={t("Điều hướng trên thiết bị nhỏ")} className="border-t border-slate-200 bg-surface p-3 lg:hidden">
            <div className="mb-2 flex justify-end border-b border-slate-200 pb-3"><AppearanceControls /></div>
            {navItems.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                className={`mobile-nav-item ${activePage === id ? "active" : ""}`}
                onClick={() => openPage(id)}
              >
                <Icon size={17} /> {label}
              </button>
            ))}
            <a className="mobile-nav-item" href={isDemo ? '/huong-dan?demo=1' : '/huong-dan'}>
              <CircleHelp size={17} aria-hidden="true" />{" "}{t("Hướng dẫn sử dụng")}{" "}<ArrowUpRight size={14} className="ml-auto shrink-0" aria-hidden="true" />
            </a>
            <button
              className="mobile-nav-item mt-2 border-t border-slate-200 pt-3 text-red-600"
              onClick={logout}
            >
              <LogOut size={17} />{" "}{t("Đăng xuất")}{" "}</button>
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-[1440px] p-3 sm:p-6 lg:p-8">
        <SemesterPicker semester={semester} semesters={semesters} courseCount={courses.length} onChange={changeSemester} onCreate={createSemester} />
        {globalError && (
          <div className="mb-4 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{t(globalError)}</span>
            <button onClick={() => setGlobalError("")} aria-label={t("Đóng")}>
              <X size={17} />
            </button>
          </div>
        )}

        {!semester && !workspaceLoading && (
          <section className="content-panel grid min-h-[360px] place-items-center p-8 text-center">
            <div className="max-w-md">
              <CalendarRange className="mx-auto text-brand-fg" size={32} aria-hidden="true" />
              <h1 className="mt-4 text-2xl font-semibold text-ink">{t("Bắt đầu học kỳ đầu tiên")}</h1>
              <p className="mt-3 text-sm leading-7 text-slate-600">{t("Chọn “Tạo học kỳ” ở trên để bắt đầu, rồi thêm những môn bạn định học.")}</p>
            </div>
          </section>
        )}
        {workspaceLoading && <WorkspaceSkeleton semester={semester} />}

        {!workspaceLoading && semester && activePage === "courses" && (
          <CourseList
            key={semester}
            courses={courses}
            semester={semester}
            onAdd={() => setDialog({ open: true, course: null })}
            onImport={() => setImportOpen(true)}
            onEdit={(course) => setDialog({ open: true, course })}
            onDelete={(course) => requestDelete("course", course)}
          />
        )}

        {!workspaceLoading && semester && activePage === "planner" && (
          <Planner
            key={`${semester}:${coursesVersion}`}
            courses={courses}
            semester={semester}
            onAddCourse={() => setDialog({ open: true, course: null })}
            onGenerate={api.generateSchedules}
            onSave={saveSchedule}
          />
        )}

        {!workspaceLoading && semester && activePage === "saved" && (
          <SavedSchedules
            schedules={schedules}
            courses={courses}
            semester={semester}
            loading={workspaceLoading}
            onOpenPlanner={() => openPage("planner")}
            onRename={renameSchedule}
            onDelete={(schedule) => requestDelete("schedule", schedule)}
          />
        )}
      </main>

      <footer className={`mx-auto max-w-[1440px] px-4 pt-2 text-xs leading-5 text-slate-500 sm:px-6 lg:px-8 ${activePage === "planner" ? "pb-24 lg:pb-8" : "pb-8"}`}>
        <div className="flex flex-col gap-2 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-[70ch]">{t("Xếp lịch tại HCMUT Planner, đăng ký môn trên Web đăng kí môn chính thức.")}</p>
          <a href={isDemo ? "/huong-dan?demo=1" : "/huong-dan"} className="inline-flex min-h-6 items-center gap-1 font-medium text-slate-600 underline underline-offset-4 hover:text-brand-fg">{t("Hướng dẫn sử dụng")}{" "}<ArrowUpRight size={13} aria-hidden="true" /></a>
        </div>
      </footer>

      <CourseDialog
        open={dialog.open}
        course={dialog.course}
        semester={semester}
        onClose={() => setDialog({ open: false, course: null })}
        onSave={saveCourse}
      />

      <HcmutImportDialog
        open={importOpen}
        courses={courses}
        semester={semester}
        onClose={() => setImportOpen(false)}
        onImport={importCourses}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={
          pendingDelete?.type === "course" ? t("Xóa môn học?") : t("Xóa lịch đã lưu?")
        }
        confirmLabel={pendingDelete?.type === "course" ? t("Xóa môn") : t("Xóa lịch")}
        loading={deleteLoading}
        error={deleteError}
        onCancel={closeDeleteDialog}
        onConfirm={confirmDelete}
      >
        {pendingDelete?.type === "course" ? (
          <>{t("Bạn sắp xóa")}{" "}
            <strong className="font-semibold text-slate-900">
              {pendingDelete.item.code} · {pendingDelete.item.name}
            </strong>
            .
            <span className="mt-2 block">{t("Các lớp của môn này cũng sẽ bị xóa. Lịch đã lưu không thay đổi.")}{" "}</span>
          </>
        ) : (
          <>{t("Lịch")}{" "}
            <strong className="font-semibold text-slate-900">
              “{pendingDelete?.item.name}”
            </strong>{" "}{t("sẽ bị xóa. Bạn không thể khôi phục lịch này sau khi xóa.")}{" "}</>
        )}
      </ConfirmDialog>
    </div>
  );
}
