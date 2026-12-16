import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Plus, Sparkles, Square } from 'lucide-react';
import type { Item } from '../types';
import { useData } from '../lib/store';
import { useLang } from '../lib/i18n';
import { AI_GONE, aiErrorText, baristaRules, splitReply, useAI } from '../lib/ai';
import { freshMemory, guideReply } from '../lib/guide';
import { errCode } from '../lib/claude';
import { price } from '../lib/format';
import { CloseButton, Photo, Sheet } from './ui';

interface Turn {
  role: 'user' | 'assistant';
  content: string;
  error?: boolean;
}

const STARTERS = {
  ar: ['اقترح لي ريوق', 'أبغى شي بارد ومنعش', 'شي حلو مع القهوة', 'أطباق نباتية', 'وش الأكثر طلباً؟'],
  en: ['Suggest a breakfast', 'Something cold and refreshing', 'A sweet treat with coffee', 'Vegetarian dishes', "What's most popular?"],
};

/**
 * The guests' assistant: suggests dishes from the menu and adds them to the order. It answers
 * from the menu inside the page (lib/guide), so it works for every guest with no account.
 * Where the owner allows it and the guest is signed in to Claude, Claude answers instead.
 */
export default function Barista({
  onClose,
  onOpen,
  onQuickAdd,
  initial,
}: {
  onClose: () => void;
  onOpen: (i: Item) => void;
  onQuickAdd: (i: Item) => void;
  initial?: string;
}) {
  const { data } = useData();
  const { lang, t } = useLang();
  const { sample, disable } = useAI();
  const claude = __CLOUD__ && sample && data.settings.aiAnswers ? sample : null;
  const memory = useRef(freshMemory());
  const [turns, setTurns] = useState<Turn[]>([]);
  const [live, setLive] = useState<string | null>(null);
  const [text, setText] = useState('');
  const ctl = useRef<AbortController | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const ar = lang === 'ar';
  const started = useRef(false);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [turns, live]);
  useEffect(() => () => ctl.current?.abort(), []);

  const send = async (msg: string) => {
    const q = msg.trim();
    if (!q || live !== null) return;
    const history = [...turns.filter((x) => !x.error), { role: 'user' as const, content: q }].slice(-10);
    setTurns((ts) => [...ts, { role: 'user', content: q }]);
    setText('');
    setLive('');
    const c = new AbortController();
    ctl.current = c;
    if (!claude) {
      // The built-in guide answers at once; it is shown after a short pause, word by word, so it reads as a reply.
      const reply = guideReply(q, memory.current, data, lang);
      memory.current = reply.memory;
      const parts = reply.text.split(/(\s+)/);
      let shown = '';
      await new Promise((r) => setTimeout(r, 420));
      for (let k = 0; k < parts.length && !c.signal.aborted; k++) {
        shown += parts[k];
        if (k % 2 === 0) {
          setLive(shown);
          await new Promise((r) => setTimeout(r, 22));
        }
      }
      setTurns((ts) => [...ts, { role: 'assistant', content: reply.text }]);
      setLive(null);
      ctl.current = null;
      return;
    }
    try {
      const rules = baristaRules(data, lang);
      // Standing instructions lead as a user turn; the guest's own turns follow.
      const input = [{ role: 'user' as const, content: rules }, ...history];
      const { text: answer } = await claude(input, { modelTier: 'quick', cache: false, signal: c.signal, onText: ({ text: tx }) => setLive(tx) });
      setTurns((ts) => [...ts, { role: 'assistant', content: answer }]);
    } catch (e) {
      const code = errCode(e);
      const partial = (e as { text?: string })?.text;
      if (code === 'cancelled') {
        if (partial) setTurns((ts) => [...ts, { role: 'assistant', content: partial }]);
      } else {
        setTurns((ts) => [...ts, { role: 'assistant', content: aiErrorText(e, lang), error: true }]);
        if (AI_GONE.has(code)) window.setTimeout(disable, 2500);
      }
    } finally {
      setLive(null);
      ctl.current = null;
    }
  };

  useEffect(() => {
    if (initial && !started.current) {
      started.current = true;
      send(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  const busy = live !== null;
  const bubbles = live !== null ? [...turns, { role: 'assistant' as const, content: live }] : turns;

  return (
    <Sheet onClose={onClose} label={ar ? 'المساعد الذكي' : 'Smart assistant'}>
      <div className="flex items-center gap-3 border-b border-line bg-brand px-5 py-4 text-brand-ink">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/15">
          <Sparkles size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[22px] leading-tight">{ar ? 'مساعد أوف الذكي' : claude ? 'Your AI barista' : 'Your menu assistant'}</h2>
          <p className="text-[13px] opacity-80">{ar ? 'اسألني وأقترح عليك من منيونا' : 'Ask me, I’ll suggest from our menu'}</p>
        </div>
        <CloseButton onClick={onClose} />
      </div>

      <div ref={list} className="min-h-[300px] flex-1 space-y-4 overflow-y-auto bg-page px-4 py-5 sm:px-6" aria-live="polite">
        {bubbles.length === 0 && (
          <div className="anim-fade">
            <p className="max-w-[85%] rounded-3xl rounded-ss-md bg-white px-4 py-3 text-[16px] leading-relaxed shadow-card">
              {ar ? 'أهلاً وسهلاً! وش تشتهي اليوم؟ أقدر أقترح لك ريوق، قهوة، أو شي خفيف.' : 'Welcome! What are you in the mood for? I can suggest breakfast, coffee or something light.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {STARTERS[lang].map((s) => (
                <button key={s} type="button" onClick={() => send(s)} className="h-11 rounded-full border border-brand-line bg-white px-4 text-[15px] text-brand transition active:scale-95">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {bubbles.map((b, n) =>
          b.role === 'user' ? (
            <p key={n} className="ms-auto w-fit max-w-[85%] rounded-3xl rounded-se-md bg-brand px-4 py-3 text-[16px] text-brand-ink">
              {b.content}
            </p>
          ) : (
            <div key={n} className="max-w-[92%] space-y-2">
              {b.content === '' ? (
                <p className="flex w-fit items-center gap-2 rounded-3xl rounded-ss-md bg-white px-4 py-3 text-muted shadow-card">
                  <span className="flex gap-1" aria-hidden>
                    <span className="h-2 w-2 animate-bounce rounded-full bg-brand [animation-delay:-.2s]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-brand [animation-delay:-.1s]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-brand" />
                  </span>
                  {ar ? 'لحظة أفكّر…' : 'Thinking…'}
                </p>
              ) : (
                splitReply(b.content, data).map((part, k) =>
                  part.kind === 'text' ? (
                    <p key={k} className={`w-fit whitespace-pre-line rounded-3xl rounded-ss-md px-4 py-3 text-[16px] leading-relaxed shadow-card ${'error' in b && b.error ? 'bg-[#fbe9e7] text-[#8c2b1f]' : 'bg-white'}`}>
                      {part.text}
                    </p>
                  ) : (
                    <SuggestedItem key={k} item={part.item} onOpen={onOpen} onQuickAdd={onQuickAdd} />
                  ),
                )
              )}
            </div>
          ),
        )}
      </div>

      <form
        className="safe-b border-t border-line bg-white px-4 pt-3 sm:px-6"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <div className="flex items-center gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={ar ? 'اكتب سؤالك… مثلاً: شي خفيف بدون حليب' : 'Ask anything… e.g. something light without milk'}
            className="h-12 min-w-0 flex-1 rounded-full border border-line bg-page px-4 text-[16px] outline-none focus:border-brand"
            maxLength={400}
            aria-label={ar ? 'سؤالك' : 'Your question'}
          />
          {busy ? (
            <button type="button" onClick={() => ctl.current?.abort()} aria-label={ar ? 'إيقاف' : 'Stop'} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-ink text-white">
              <Square size={16} fill="currentColor" />
            </button>
          ) : (
            <button type="submit" disabled={!text.trim()} aria-label={ar ? 'إرسال' : 'Send'} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand text-brand-ink disabled:opacity-40">
              <ArrowUp size={20} />
            </button>
          )}
        </div>
        <p className="py-2 text-center text-[12px] text-muted">
          {claude
            ? ar
              ? 'اقتراحات بالذكاء الاصطناعي وقد تخطئ أحياناً. لأي حساسية غذائية، تأكّد من الموظف.'
              : 'AI suggestions can be wrong. For any food allergy, please confirm with our staff.'
            : ar
              ? 'اقتراحات من منيونا. لأي حساسية غذائية، تأكّد من الموظف.'
              : 'Suggestions from our menu. For any food allergy, please confirm with our staff.'}
        </p>
      </form>
      <span className="sr-only">{t('close')}</span>
    </Sheet>
  );
}

function SuggestedItem({ item, onOpen, onQuickAdd }: { item: Item; onOpen: (i: Item) => void; onQuickAdd: (i: Item) => void }) {
  const { data } = useData();
  const { tl, lang, t } = useLang();
  const ordering = data.settings.orderMode === 'order' && !item.soldOut;
  return (
    <div className="anim-rise flex items-center gap-3 rounded-2xl border border-line bg-white p-2 pe-3 shadow-card">
      <button type="button" onClick={() => onOpen(item)} className="flex min-w-0 flex-1 items-center gap-3 text-start">
        <span className="h-16 w-16 shrink-0 overflow-hidden rounded-xl">
          <Photo src={item.thumb || item.image} icon={item.icon} alt="" iconSize={26} />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[16px] font-medium">{tl(item.name)}</span>
          <span className="block text-[14px] font-semibold text-brand tabular-nums">{price(item.price, data.settings, lang)}</span>
        </span>
      </button>
      {ordering && (
        <button
          type="button"
          onClick={() => onQuickAdd(item)}
          aria-label={`${t('addToOrder')}: ${tl(item.name)}`}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand text-brand-ink transition active:scale-90"
        >
          <Plus size={20} />
        </button>
      )}
    </div>
  );
}
