"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_FAQ_CHATBOT_CONFIG, type FaqChatbotConfig } from "@/types/siteSettings";

interface PublicFaqItem {
  id: number | string;
  category?: string;
  question: string;
  answer: string;
  sort_order?: number;
}

interface ChatTurn {
  uid: string;
  faqId: number | string;
  question: string;
  answer: string;
}

function normalizeWhatsappDigits(raw?: string): string {
  const digits = String(raw || "").replace(/[^0-9]/g, "");
  if (!digits) return "919045301702";
  return digits.length === 10 ? `91${digits}` : digits;
}

export default function FaqChatbotWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [config, setConfig] = useState<FaqChatbotConfig>(DEFAULT_FAQ_CHATBOT_CONFIG);
  const [siteWhatsappRaw, setSiteWhatsappRaw] = useState<string>("");
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  const [faqs, setFaqs] = useState<PublicFaqItem[]>([]);
  const [faqsLoading, setFaqsLoading] = useState(true);
  const [faqsError, setFaqsError] = useState(false);
  const [searchFilter, setSearchFilter] = useState("");

  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [showQuestions, setShowQuestions] = useState(true);

  const bodyEndRef = useRef<HTMLDivElement | null>(null);
  const questionsBoxRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const fetchFaqs = useCallback(async () => {
    setFaqsLoading(true);
    setFaqsError(false);
    try {
      const res = await fetch("/api/v1/cms/faqs", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!mountedRef.current) return;
      if (json?.success && Array.isArray(json.data)) {
        setFaqs(json.data);
      } else {
        setFaqs([]);
      }
    } catch {
      if (mountedRef.current) setFaqsError(true);
    } finally {
      if (mountedRef.current) setFaqsLoading(false);
    }
  }, []);

  // Load CMS settings + FAQs cleanly on mount (empty deps avoids premature effect cleanup)
  useEffect(() => {
    mountedRef.current = true;

    fetch("/api/v1/cms/settings", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!mountedRef.current || !json?.success) return;
        const d = json.data || {};
        if (d.faqChatbot) {
          setConfig({ ...DEFAULT_FAQ_CHATBOT_CONFIG, ...d.faqChatbot });
        }
        if (d.site?.whatsappRaw || d.site?.whatsapp) {
          setSiteWhatsappRaw(d.site.whatsappRaw || d.site.whatsapp || "");
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mountedRef.current) setSettingsLoaded(true);
      });

    fetchFaqs();

    return () => {
      mountedRef.current = false;
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, [fetchFaqs]);

  // Escape key closes panel cleanly
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  // Scroll smoothly whenever a new answer arrives or question list opens
  useEffect(() => {
    if (!isOpen) return;
    const id = requestAnimationFrame(() => {
      if (showQuestions && turns.length > 0 && questionsBoxRef.current) {
        questionsBoxRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
      } else {
        bodyEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
      }
    });
    return () => cancelAnimationFrame(id);
  }, [isOpen, turns, pendingQuestion, showQuestions]);

  const filteredFaqs = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    if (!q) return faqs;
    return faqs.filter(
      (f) =>
        f.question.toLowerCase().includes(q) ||
        f.answer.toLowerCase().includes(q) ||
        (f.category || "").toLowerCase().includes(q)
    );
  }, [faqs, searchFilter]);

  if (settingsLoaded && config.enabled === false) {
    return null;
  }

  const waDigits = normalizeWhatsappDigits(config.whatsappNumber?.trim() || siteWhatsappRaw);

  const buildWhatsappHref = (questionText?: string) => {
    const prefix =
      config.whatsappPrefillPrefix ||
      DEFAULT_FAQ_CHATBOT_CONFIG.whatsappPrefillPrefix;
    const text = questionText
      ? `${prefix} "${questionText}"`
      : "Hi PrimeRides Concierge, I need help with a self-drive car rental.";
    return `https://api.whatsapp.com/send?phone=${waDigits}&text=${encodeURIComponent(text)}`;
  };

  const handleSelectFaq = (faq: PublicFaqItem) => {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    setShowQuestions(false);
    setPendingQuestion(faq.question);

    typingTimerRef.current = setTimeout(() => {
      if (!mountedRef.current) return;
      setTurns((prev) => [
        ...prev,
        {
          uid: `${faq.id}-${Date.now()}`,
          faqId: faq.id,
          question: faq.question,
          answer: faq.answer,
        },
      ]);
      setPendingQuestion(null);
    }, 180);
  };

  const handleReset = () => {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    setPendingQuestion(null);
    setTurns([]);
    setSearchFilter("");
    setShowQuestions(true);
  };

  const lastQuestion = pendingQuestion || turns[turns.length - 1]?.question;

  return (
    <div className="pr-faq-chatbot-root" data-open={isOpen ? "true" : "false"}>
      {isOpen && (
        <div
          className="pr-faq-chatbot-window"
          role="dialog"
          aria-modal="false"
          aria-label={config.botName || "PrimeRides FAQ Assistant"}
        >
          {/* Header */}
          <div className="pr-faq-chatbot-header">
            <div className="pr-faq-chatbot-brand">
              <div className="pr-faq-chatbot-avatar" aria-hidden="true">
                <i className="fa-solid fa-comments" />
              </div>
              <div className="min-w-0">
                <div className="pr-faq-chatbot-title">
                  {config.botName || DEFAULT_FAQ_CHATBOT_CONFIG.botName}
                </div>
                <div className="pr-faq-chatbot-subtitle">
                  <span className="pr-faq-online-dot" aria-hidden="true" />
                  <span>{config.subtitle || DEFAULT_FAQ_CHATBOT_CONFIG.subtitle}</span>
                </div>
              </div>
            </div>

            <div className="pr-faq-chatbot-header-actions">
              {turns.length > 0 && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="pr-faq-icon-btn"
                  title="Start over & view all questions"
                  aria-label="Start over"
                >
                  <i className="fa-solid fa-rotate-left" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="pr-faq-icon-btn"
                title="Close assistant"
                aria-label="Close FAQ assistant"
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Scrollable Guided Q&A Stream */}
          <div className="pr-faq-chatbot-body">
            {/* Welcome Bubble */}
            <div className="pr-faq-msg-bot">
              <p className="mb-0">
                {config.welcomeMessage || DEFAULT_FAQ_CHATBOT_CONFIG.welcomeMessage}
              </p>
            </div>

            {/* Completed Q&A Turns */}
            {turns.map((turn) => (
              <React.Fragment key={turn.uid}>
                <div className="pr-faq-msg-user">
                  <span>{turn.question}</span>
                </div>

                <div className="pr-faq-msg-bot pr-faq-msg-answer">
                  <p className="mb-0">{turn.answer}</p>

                  <div className="pr-faq-answer-actions">
                    <a
                      href={buildWhatsappHref(turn.question)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pr-faq-wa-btn"
                    >
                      <i className="fa-brands fa-whatsapp" aria-hidden="true" />
                      <span>
                        {config.whatsappCtaLabel ||
                          DEFAULT_FAQ_CHATBOT_CONFIG.whatsappCtaLabel}
                      </span>
                    </a>

                    <button
                      type="button"
                      onClick={() => setShowQuestions(true)}
                      className="pr-faq-more-btn"
                    >
                      <i className="fa-regular fa-circle-question" aria-hidden="true" />
                      <span>
                        {config.askAnotherLabel ||
                          DEFAULT_FAQ_CHATBOT_CONFIG.askAnotherLabel}
                      </span>
                    </button>
                  </div>
                </div>
              </React.Fragment>
            ))}

            {/* Immediate Question Echo + Brief Typing Indicator */}
            {pendingQuestion && (
              <>
                <div className="pr-faq-msg-user">
                  <span>{pendingQuestion}</span>
                </div>
                <div className="pr-faq-msg-bot pr-faq-typing" aria-live="polite">
                  <span />
                  <span />
                  <span />
                </div>
              </>
            )}

            {/* Interactive FAQ Question Selector */}
            {showQuestions && !pendingQuestion && (
              <div ref={questionsBoxRef} className="pr-faq-picker-card">
                <div className="pr-faq-picker-head">
                  <span>
                    {turns.length > 0 ? "Choose another question" : "Frequently Asked Questions"}
                  </span>
                  {turns.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowQuestions(false)}
                      className="pr-faq-picker-hide"
                    >
                      Hide
                    </button>
                  )}
                </div>

                {faqs.length > 4 && (
                  <div className="pr-faq-filter-wrap">
                    <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
                    <input
                      type="search"
                      value={searchFilter}
                      onChange={(e) => setSearchFilter(e.target.value)}
                      placeholder="Filter questions..."
                      aria-label="Filter FAQ questions"
                      className="pr-faq-filter-input"
                    />
                  </div>
                )}

                {faqsLoading ? (
                  <div className="pr-faq-empty">Loading questions...</div>
                ) : faqsError ? (
                  <div className="pr-faq-empty">
                    Unable to load questions right now.{" "}
                    <button
                      type="button"
                      onClick={fetchFaqs}
                      className="pr-faq-picker-hide"
                      style={{ color: "#9a7514", textDecoration: "underline", marginLeft: "4px" }}
                    >
                      Retry
                    </button>
                  </div>
                ) : filteredFaqs.length === 0 ? (
                  <div className="pr-faq-empty">
                    {faqs.length === 0
                      ? "No FAQs published yet. Chat with us directly on WhatsApp below."
                      : "No matching question found. Try another keyword or chat on WhatsApp."}
                  </div>
                ) : (
                  <div className="pr-faq-question-list">
                    {filteredFaqs.map((faq) => (
                      <button
                        key={faq.id}
                        type="button"
                        onClick={() => handleSelectFaq(faq)}
                        className="pr-faq-question-btn"
                      >
                        <span>{faq.question}</span>
                        <i className="fa-solid fa-chevron-right" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div ref={bodyEndRef} />
          </div>

          {/* Persistent WhatsApp Direct Strip (No Free-Text Chat Box) */}
          <div className="pr-faq-chatbot-footer">
            <span className="pr-faq-footer-hint">Need quick personal help?</span>
            <a
              href={buildWhatsappHref(lastQuestion)}
              target="_blank"
              rel="noopener noreferrer"
              className="pr-faq-footer-wa-link"
            >
              <i className="fa-brands fa-whatsapp" aria-hidden="true" />
              <span>
                {config.whatsappCtaLabel || DEFAULT_FAQ_CHATBOT_CONFIG.whatsappCtaLabel}
              </span>
            </a>
          </div>
        </div>
      )}

      {/* Floating Launcher Pill */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`pr-faq-chatbot-launcher ${isOpen ? "is-open" : ""}`}
        aria-expanded={isOpen}
        aria-label={isOpen ? "Close FAQ Assistant" : "Open FAQ & WhatsApp Help"}
      >
        <span className="pr-faq-launcher-badge" aria-hidden="true">
          <i className={isOpen ? "fa-solid fa-xmark" : "fa-solid fa-circle-question"} />
        </span>
        <span className="pr-faq-launcher-text">
          {isOpen ? "Close Help" : config.launcherLabel || DEFAULT_FAQ_CHATBOT_CONFIG.launcherLabel}
        </span>
      </button>
    </div>
  );
}
