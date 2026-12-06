import { usePreferences } from '../lib/PreferencesProvider.js';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import Brand from '../components/Brand.js';
import AppearanceControls from '../components/AppearanceControls.js';
import GuideScreenshot from '../components/GuideScreenshot.js';
import GuideImage from '../components/GuideImage.js';
import { guideImageFrames } from '../content/guideImageFrames.js';
import { findGuideImage, guideSections } from '../content/userGuide.js';
import { overviewSections, plannerFeatures, plannerLimits } from '../content/documentation.js';

const tabs = [
  { id: 'gioi-thieu', label: 'Giới thiệu & tính năng' },
  { id: 'cach-su-dung', label: 'Cách sử dụng' },
] as const;
type GuideTab = typeof tabs[number]['id'];

function readTab(): GuideTab {
  const isStepLink = guideSections.some(section => `#${section.id}` === window.location.hash);
  return new URLSearchParams(window.location.search).get('tab') === 'cach-su-dung' || isStepLink ? 'cach-su-dung' : 'gioi-thieu';
}

export default function UserGuide({ preview = false }: { preview?: boolean }) {
  const imageKey = new URLSearchParams(window.location.search).get('anh') || '';
  return imageKey && Object.hasOwn(guideImageFrames, imageKey) ? <GuideImagePreview imageKey={imageKey} /> : <GuideContent preview={preview} />;
}

function GuideImagePreview({ imageKey }: { imageKey: string }) {
  const { t } = usePreferences();
  const src = findGuideImage(imageKey);
  const section = guideSections.find(step => step.imageKey === imageKey);
  const sectionId = section?.id ?? 'them-mon';
  const alt = imageKey === '03-them-mon'
    ? 'Sao chép danh sách lớp từ Web đăng kí môn chính thức'
    : section?.imageAlt ?? 'Dán nội dung vào HCMUT Planner';
  return <main className="min-h-screen bg-slate-100 p-4 sm:p-8">
    <a href={`/huong-dan?tab=cach-su-dung#${sectionId}`} className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-brand-fg"><ArrowLeft size={16} />{" "}{t("Quay lại hướng dẫn")}</a>
    {src && <div className="mx-auto max-w-[1800px] overflow-hidden rounded-lg border border-slate-200 bg-surface"><GuideImage src={src} alt={t(alt)} frame={guideImageFrames[imageKey]} /></div>}
  </main>;
}

function GuideContent({ preview = false }: { preview?: boolean }) {
  const { t } = usePreferences();
  const appHref = preview ? '/?demo=1' : '/';
  const loginHref = preview ? '/?demo=1&screen=login' : '/';
  const [activeTab, setActiveTab] = useState<GuideTab>(readTab);
  const contents = activeTab === 'gioi-thieu' ? overviewSections : guideSections;

  useEffect(() => {
    const syncTab = () => setActiveTab(readTab());
    window.addEventListener('popstate', syncTab);
    window.addEventListener('hashchange', syncTab);
    return () => {
      window.removeEventListener('popstate', syncTab);
      window.removeEventListener('hashchange', syncTab);
    };
  }, []);

  useEffect(() => {
    if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, [activeTab]);

  function changeTab(tab: GuideTab, scroll = false) {
    if (tab !== activeTab) {
      const url = new URL(window.location.href);
      if (tab === 'gioi-thieu') url.searchParams.delete('tab');
      else url.searchParams.set('tab', tab);
      url.hash = '';
      window.history.pushState(null, '', url.pathname + url.search);
      setActiveTab(tab);
    }
    if (scroll) requestAnimationFrame(() => {
      document.getElementById(`doc-tab-${tab}`)?.focus({ preventScroll: true });
      document.getElementById('documentation-tabs')?.scrollIntoView({ block: 'start' });
    });
  }

  function navigateTabs(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    changeTab(tabs[next].id);
    document.getElementById(`doc-tab-${tabs[next].id}`)?.focus();
  }

  return (
    <div className="min-h-screen bg-surface text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-surface/95 backdrop-blur">
        <div className="mx-auto grid min-h-16 max-w-6xl grid-cols-[1fr_auto] items-center gap-2 px-4 py-2 sm:flex sm:gap-3 sm:px-6">
          <a href={appHref} className="order-1 rounded" aria-label={t("HCMUT Planner — về ứng dụng")}><Brand /></a>
          <div className="order-3 col-span-2 flex justify-end sm:order-2 sm:ml-auto"><AppearanceControls /></div>
          <a href={loginHref} className="order-2 inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-2 text-sm font-medium text-slate-600 hover:text-brand-fg sm:order-3"><ArrowLeft size={16} aria-hidden="true" />{" "}{t("Quay lại")}</a>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-9 sm:px-6 sm:py-12">
        <div className="mb-7">
          <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{t("Hướng dẫn sử dụng")}</h1>
          <p className="mt-3 max-w-[60ch] text-base leading-7 text-slate-600">{t("Những điều cần biết để chuẩn bị lịch học trước ngày đăng ký môn.")}</p>
        </div>

        <div id="documentation-tabs" role="tablist" aria-label={t("Nội dung tài liệu")} className="mb-9 grid scroll-mt-36 sm:scroll-mt-20 grid-cols-2 border-b border-slate-200 sm:flex sm:gap-6">
          {tabs.map((tab, index) => (
            <button key={tab.id} id={`doc-tab-${tab.id}`} role="tab" type="button" aria-selected={activeTab === tab.id} aria-controls={`doc-panel-${tab.id}`} tabIndex={activeTab === tab.id ? 0 : -1} onClick={() => changeTab(tab.id)} onKeyDown={event => navigateTabs(event, index)} className={`-mb-px min-h-12 border-b-2 px-2 py-3 text-sm font-semibold transition-colors sm:px-0 ${activeTab === tab.id ? 'border-brand text-brand-fg' : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-ink'}`}>
              {t(tab.label)}
            </button>
          ))}
        </div>

        <div className="grid items-start gap-10 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-14">
          <nav className="lg:sticky lg:top-24" aria-label={t("Mục lục hướng dẫn")}>
            <p className="mb-3 px-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{t("Trong phần này")}</p>
            <ol className="grid gap-1 sm:grid-cols-2 lg:grid-cols-1">
              {contents.map((section, index) => (
                <li key={section.id}><a href={`#${section.id}`} className="flex min-h-10 items-start gap-2.5 rounded-lg px-2 py-2 text-sm leading-5 text-slate-600 hover:bg-brand-soft hover:text-brand-fg">{activeTab === 'cach-su-dung' && <span className="w-4 shrink-0 text-slate-400 tabular-nums">{index + 1}.</span>}{t(section.title)}</a></li>
              ))}
            </ol>
          </nav>

          <div className="min-w-0">
          <article hidden={activeTab !== 'gioi-thieu'} role="tabpanel" id="doc-panel-gioi-thieu" aria-labelledby="doc-tab-gioi-thieu" tabIndex={0} className="rounded-sm">
            <section id="muc-dich" className="scroll-mt-36 sm:scroll-mt-24 border-b border-slate-200 pb-8">
              <h2 className="text-2xl font-semibold tracking-tight text-ink">{t("Mục đích sử dụng")}</h2>
              <p className="mt-4 max-w-[65ch] text-sm leading-7 text-slate-700">{t("Mỗi kỳ đăng ký môn, chọn đủ môn mới là một nửa công việc. Bạn còn phải so giờ học giữa các lớp, tránh trùng lịch và tìm cách bớt những ngày chỉ lên trường học một buổi.")}</p>
              <p className="mt-3 max-w-[65ch] text-sm leading-7 text-slate-700">{t("HCMUT Planner giúp bạn làm phần đó. Thêm các lớp có thể học, ứng dụng sẽ gợi ý lịch theo hướng")}{" "}<strong className="font-semibold text-ink">{t("ít ngày lên trường hơn")}</strong>{t(". Nếu đã chốt một lớp hoặc muốn tự chọn, bạn vẫn có thể chỉnh theo ý mình.")}</p>
              <p className="mt-5 border-l-2 border-brand pl-4 text-sm leading-7 text-slate-600">{t("HCMUT Planner hỗ trợ chuẩn bị lịch học, không thực hiện đăng ký môn. Khi đã chọn được lịch, hãy đăng ký và kiểm tra kết quả trên Web đăng kí môn chính thức.")}</p>
            </section>
            <section id="tinh-nang" className="scroll-mt-36 sm:scroll-mt-24 border-b border-slate-200 py-8">
              <h2 className="text-xl font-semibold tracking-tight text-ink">{t("Bạn có thể làm gì?")}</h2>
              <dl className="mt-2 divide-y divide-slate-100">
                {plannerFeatures.map((feature, index) => (
                  <div key={feature.title} className="flex gap-4 py-5">
                    <span className="pt-0.5 text-xs font-medium tabular-nums text-slate-400" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                    <div><dt className="text-sm font-semibold text-ink">{t(feature.title)}</dt><dd className="mt-1.5 max-w-[65ch] text-sm leading-7 text-slate-600">{t(feature.description)}</dd></div>
                  </div>
                ))}
              </dl>
            </section>
            <section id="pham-vi" className="scroll-mt-36 sm:scroll-mt-24 py-8">
              <h2 className="text-xl font-semibold tracking-tight text-ink">{t("Những điều cần biết")}</h2>
              <ul className="mt-4 list-disc space-y-3 pl-5 text-sm leading-7 text-slate-600 marker:text-slate-400">
                {plannerLimits.map(limit => <li key={limit} className="pl-1">{t(limit)}</li>)}
              </ul>
            </section>
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-brand-soft px-5 py-5">
              <p className="text-sm font-medium text-slate-700">{t("Bắt đầu với học kỳ bạn đang chuẩn bị.")}</p>
              <button className="primary-button" onClick={() => changeTab('cach-su-dung', true)}>{t("Xem cách sử dụng")}{" "}<ArrowRight size={16} aria-hidden="true" /></button>
            </div>
          </article>
          <article hidden={activeTab !== 'cach-su-dung'} role="tabpanel" id="doc-panel-cach-su-dung" aria-labelledby="doc-tab-cach-su-dung" tabIndex={0} className="rounded-sm">
            <h2 className="mb-8 text-2xl font-semibold tracking-tight text-ink">{t("Xếp lịch từng bước")}</h2>
            {guideSections.map((section, index) => (
              <section key={section.id} id={section.id} className="mb-10 scroll-mt-36 sm:scroll-mt-24 border-b border-slate-200 pb-10 last:mb-0 last:border-0">
                <div className="flex items-center gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-sm font-semibold text-brand-fg" aria-hidden="true">{index + 1}</span>
                  <h2 className="text-xl font-semibold tracking-tight text-ink">{t(section.title)}</h2>
                </div>
                <p className="mt-4 max-w-[62ch] text-sm leading-7 text-slate-600">
                  {section.link && <><a href={section.link.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand-fg underline underline-offset-4">{t(section.link.label)}<ArrowUpRight size={14} aria-hidden="true" /></a>{' '}</>}
                  {t(section.description)}
                </p>
                {section.steps && <ol className="mt-4 max-w-[62ch] list-decimal space-y-2 pl-5 text-sm leading-7 text-slate-700 marker:tabular-nums marker:text-slate-400">
                  {section.steps.map((step) => <li key={step} className="pl-1">{t(step)}</li>)}
                </ol>}
                {section.note && <p className="mt-5 max-w-[62ch] rounded-lg border border-blue-100 bg-brand-soft px-4 py-3 text-sm leading-6 text-slate-700">{t(section.note)}</p>}
                {section.alternative && <p className="mt-4 max-w-[62ch] text-sm leading-7 text-slate-600">{t(section.alternative)}</p>}
                <GuideScreenshot src={findGuideImage(section.imageKey)} alt={t(section.imageAlt)} imageKey={section.imageKey} caption={section.id === 'them-mon' ? t("Bước 1. Sao chép từ Web đăng kí môn chính thức") : undefined} />
                {section.id === 'them-mon' && <GuideScreenshot src={findGuideImage('03-dan-vao-planner')} alt={t("Dán nội dung vào HCMUT Planner và nhấn Xem danh sách lớp")} imageKey="03-dan-vao-planner" caption={t("Bước 2. Dán vào HCMUT Planner")} />}
              </section>
            ))}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-brand-soft px-5 py-5">
              <p className="text-sm font-medium text-slate-700">{t("Đã có danh sách môn? Quay lại HCMUT Planner để xếp lịch.")}</p>
              <a className="primary-button" href={appHref}>{t("Bắt đầu xếp lịch")}</a>
            </div>
          </article>
          </div>
        </div>
      </main>
    </div>
  );
}
