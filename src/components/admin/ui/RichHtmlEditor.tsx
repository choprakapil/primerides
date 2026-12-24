"use client";

import React, { useEffect, useRef, useState } from "react";
import { MediaPickerModal } from "./MediaPickerModal";

export interface RichHtmlEditorProps {
  value: string;
  onChange: (html: string) => void;
  label?: string;
  helperText?: string;
  placeholder?: string;
  minHeight?: number;
}

/**
 * Full CKEditor-style React 19 WYSIWYG HTML Editor:
 * Headings H1-H6/P/Quote/Code, Font Size, Text/Bg Colors, Bold/Italic/Underline/Strike/Sub/Sup,
 * Alignments, Indent/Outdent, Lists, Hyperlink + Unlink, Image (Upload / Media Library / URL),
 * Custom Table Grid/Prompt, Horizontal Rule, Undo/Redo, Fullscreen Maximize, Word/Char Counter, and Source HTML mode.
 */
export function RichHtmlEditor({
  value,
  onChange,
  label,
  helperText,
  placeholder,
  minHeight = 320,
}: RichHtmlEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const imgUploadRef = useRef<HTMLInputElement>(null);
  const [sourceMode, setSourceMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMediaOpen, setIsMediaOpen] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [foreColor, setForeColor] = useState("#090e1a");
  const [hiliteColor, setHiliteColor] = useState("#fef3c7");

  useEffect(() => {
    if (!sourceMode && editorRef.current && editorRef.current.innerHTML !== (value || "")) {
      editorRef.current.innerHTML = value || "";
    }
  }, [value, sourceMode]);

  const emitChange = () => {
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const exec = (command: string, arg?: string) => {
    if (sourceMode) return;
    editorRef.current?.focus();
    try {
      document.execCommand(command, false, arg);
      emitChange();
    } catch {
      // Ignore unsupported command edge cases
    }
  };

  const handleInsertLink = () => {
    if (sourceMode) return;
    const url = window.prompt("Enter link URL (e.g. /cars or https://...):", "/cars");
    if (!url) return;
    exec("createLink", url);
  };

  const handleInsertImageUrl = () => {
    if (sourceMode) return;
    const url = window.prompt("Enter image URL (e.g. /assets/img/cars/1.jpg or https://...):");
    if (!url) return;
    exec(
      "insertHTML",
      `<img src="${url.replace(/"/g, "&quot;")}" alt="PrimeRides" style="max-width:100%;height:auto;border-radius:12px;margin:10px 0;" />`
    );
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "cms");
      const res = await fetch("/api/v1/admin/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (res.ok && data?.data?.url) {
        exec(
          "insertHTML",
          `<img src="${data.data.url}" alt="SEO Visual" style="max-width:100%;height:auto;border-radius:12px;margin:10px 0;" />`
        );
      } else {
        alert(data?.error || "Failed to upload image.");
      }
    } catch {
      alert("Network error uploading image.");
    } finally {
      setUploadingImg(false);
      if (imgUploadRef.current) imgUploadRef.current.value = "";
    }
  };

  const handleInsertTable = () => {
    if (sourceMode) return;
    const rowsRaw = window.prompt("Number of data rows (1-10):", "3");
    const colsRaw = window.prompt("Number of columns (1-6):", "3");
    const rows = Math.min(10, Math.max(1, parseInt(rowsRaw || "3", 10) || 3));
    const cols = Math.min(6, Math.max(1, parseInt(colsRaw || "3", 10) || 3));

    const headerCells = Array.from({ length: cols })
      .map((_, c) => `<th style="padding:8px 10px;text-align:left;background:#f8fafc;border:1px solid #cbd5e1;">Column ${c + 1}</th>`)
      .join("");
    const bodyRows = Array.from({ length: rows })
      .map(
        () =>
          `<tr>${Array.from({ length: cols })
            .map(() => `<td style="padding:8px 10px;border:1px solid #e2e8f0;">Edit cell</td>`)
            .join("")}</tr>`
      )
      .join("");

    const tableHtml = `<table border="1" style="width:100%;border-collapse:collapse;margin:12px 0;"><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table><p><br/></p>`;
    exec("insertHTML", tableHtml);
  };

  const plainText = (value || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const wordCount = plainText ? plainText.split(" ").length : 0;

  return (
    <div className={isFullscreen ? "fixed inset-0 z-[9999] bg-white p-4 sm:p-6 overflow-y-auto" : "space-y-1.5"}>
      {label && (
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
          {label}
        </label>
      )}
      <div className="rounded-xl border border-slate-300 bg-white overflow-hidden shadow-xs">
        {/* Full CKEditor-Style Multi-Group Toolbar */}
        <div className="p-2 bg-slate-50 border-b border-slate-200 space-y-1.5">
          {/* Row 1: Structure, Font Size, Inline Styles & Colors */}
          <div className="flex flex-wrap items-center gap-1">
            <select
              disabled={sourceMode}
              onChange={(e) => {
                if (e.target.value) exec("formatBlock", e.target.value);
                e.target.value = "";
              }}
              defaultValue=""
              className="text-xs font-semibold bg-white border border-slate-200 rounded-md px-2 py-1 text-slate-700 disabled:opacity-40"
              title="Block Format"
            >
              <option value="" disabled>Heading / Block</option>
              <option value="P">Paragraph</option>
              <option value="H1">Heading 1</option>
              <option value="H2">Heading 2</option>
              <option value="H3">Heading 3</option>
              <option value="H4">Heading 4</option>
              <option value="H5">Heading 5</option>
              <option value="BLOCKQUOTE">Blockquote</option>
              <option value="PRE">Code Block</option>
            </select>

            <select
              disabled={sourceMode}
              onChange={(e) => {
                if (e.target.value) exec("fontSize", e.target.value);
                e.target.value = "";
              }}
              defaultValue=""
              className="text-xs font-semibold bg-white border border-slate-200 rounded-md px-2 py-1 text-slate-700 disabled:opacity-40"
              title="Font Size"
            >
              <option value="" disabled>Size</option>
              <option value="2">Small</option>
              <option value="3">Normal</option>
              <option value="4">Medium</option>
              <option value="5">Large</option>
              <option value="6">XL Heading</option>
            </select>

            <span className="h-5 w-px bg-slate-200 mx-0.5" />

            <ToolbarBtn title="Bold" disabled={sourceMode} onClick={() => exec("bold")}><strong>B</strong></ToolbarBtn>
            <ToolbarBtn title="Italic" disabled={sourceMode} onClick={() => exec("italic")}><em>I</em></ToolbarBtn>
            <ToolbarBtn title="Underline" disabled={sourceMode} onClick={() => exec("underline")}><span className="underline">U</span></ToolbarBtn>
            <ToolbarBtn title="Strikethrough" disabled={sourceMode} onClick={() => exec("strikeThrough")}><span className="line-through">S</span></ToolbarBtn>
            <ToolbarBtn title="Subscript" disabled={sourceMode} onClick={() => exec("subscript")}>X<sub>2</sub></ToolbarBtn>
            <ToolbarBtn title="Superscript" disabled={sourceMode} onClick={() => exec("superscript")}>X<sup>2</sup></ToolbarBtn>

            <span className="h-5 w-px bg-slate-200 mx-0.5" />

            {/* Text Color */}
            <label title="Text Color" className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer">
              <span>A</span>
              <input
                type="color"
                disabled={sourceMode}
                value={foreColor}
                onChange={(e) => {
                  setForeColor(e.target.value);
                  exec("foreColor", e.target.value);
                }}
                className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
              />
            </label>

            {/* Background Highlight */}
            <label title="Highlight Color" className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer">
              <span>Bg</span>
              <input
                type="color"
                disabled={sourceMode}
                value={hiliteColor}
                onChange={(e) => {
                  setHiliteColor(e.target.value);
                  exec("hiliteColor", e.target.value);
                }}
                className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
              />
            </label>

            <div className="ml-auto flex items-center gap-1">
              <ToolbarBtn title={isFullscreen ? "Exit Fullscreen" : "Maximize Editor"} onClick={() => setIsFullscreen((v) => !v)}>
                {isFullscreen ? "Exit Full" : "Maximize"}
              </ToolbarBtn>
              <button
                type="button"
                onClick={() => setSourceMode((v) => !v)}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-md border transition-colors ${
                  sourceMode
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {sourceMode ? "Visual Editor" : "<> Source HTML"}
              </button>
            </div>
          </div>

          {/* Row 2: Lists, Alignments, Indent, Media & Tables, History */}
          <div className="flex flex-wrap items-center gap-1">
            <ToolbarBtn title="Align Left" disabled={sourceMode} onClick={() => exec("justifyLeft")}>Left</ToolbarBtn>
            <ToolbarBtn title="Align Center" disabled={sourceMode} onClick={() => exec("justifyCenter")}>Center</ToolbarBtn>
            <ToolbarBtn title="Align Right" disabled={sourceMode} onClick={() => exec("justifyRight")}>Right</ToolbarBtn>
            <ToolbarBtn title="Justify" disabled={sourceMode} onClick={() => exec("justifyFull")}>Justify</ToolbarBtn>

            <span className="h-5 w-px bg-slate-200 mx-0.5" />

            <ToolbarBtn title="Bullet List" disabled={sourceMode} onClick={() => exec("insertUnorderedList")}>• UL</ToolbarBtn>
            <ToolbarBtn title="Numbered List" disabled={sourceMode} onClick={() => exec("insertOrderedList")}>1. OL</ToolbarBtn>
            <ToolbarBtn title="Increase Indent" disabled={sourceMode} onClick={() => exec("indent")}>→ Indent</ToolbarBtn>
            <ToolbarBtn title="Decrease Indent" disabled={sourceMode} onClick={() => exec("outdent")}>← Outdent</ToolbarBtn>

            <span className="h-5 w-px bg-slate-200 mx-0.5" />

            <ToolbarBtn title="Insert Link" disabled={sourceMode} onClick={handleInsertLink}>Link</ToolbarBtn>
            <ToolbarBtn title="Remove Link" disabled={sourceMode} onClick={() => exec("unlink")}>Unlink</ToolbarBtn>
            <ToolbarBtn title="Insert Image by URL" disabled={sourceMode} onClick={handleInsertImageUrl}>Img URL</ToolbarBtn>
            <ToolbarBtn title="Upload Image" disabled={sourceMode || uploadingImg} onClick={() => imgUploadRef.current?.click()}>
              {uploadingImg ? "..." : "Upload Img"}
            </ToolbarBtn>
            <ToolbarBtn title="Pick Image from Media Library" disabled={sourceMode} onClick={() => setIsMediaOpen(true)}>Library</ToolbarBtn>
            <ToolbarBtn title="Insert Table" disabled={sourceMode} onClick={handleInsertTable}>Table</ToolbarBtn>
            <ToolbarBtn title="Insert Divider Line" disabled={sourceMode} onClick={() => exec("insertHorizontalRule")}>HR</ToolbarBtn>

            <span className="h-5 w-px bg-slate-200 mx-0.5" />

            <ToolbarBtn title="Clear Formatting" disabled={sourceMode} onClick={() => exec("removeFormat")}>Clear</ToolbarBtn>
            <ToolbarBtn title="Undo" disabled={sourceMode} onClick={() => exec("undo")}>Undo</ToolbarBtn>
            <ToolbarBtn title="Redo" disabled={sourceMode} onClick={() => exec("redo")}>Redo</ToolbarBtn>
          </div>
        </div>

        <input
          ref={imgUploadRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleUploadImage}
        />

        {/* Canvas */}
        {sourceMode ? (
          <textarea
            value={value || ""}
            onChange={(e) => onChange(e.target.value)}
            style={{ minHeight: isFullscreen ? "calc(100vh - 220px)" : minHeight }}
            className="w-full p-4 font-mono text-xs text-slate-800 bg-slate-50 focus:outline-none resize-y"
            placeholder="<h2>Your Rich SEO Content</h2><p>Write headings, lists, links, images, and tables...</p>"
          />
        ) : (
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            onInput={emitChange}
            onBlur={emitChange}
            style={{ minHeight: isFullscreen ? "calc(100vh - 220px)" : minHeight }}
            className="p-4 text-sm text-slate-800 leading-relaxed focus:outline-none prose prose-sm max-w-none [&_h1]:text-xl [&_h1]:font-extrabold [&_h2]:text-lg [&_h2]:font-bold [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-base [&_h3]:font-bold [&_h3]:mt-3 [&_h3]:mb-1.5 [&_blockquote]:border-l-4 [&_blockquote]:border-amber-500 [&_blockquote]:pl-3 [&_blockquote]:italic [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:px-3 [&_th]:py-2 [&_td]:border [&_td]:border-slate-200 [&_td]:px-3 [&_td]:py-2 [&_a]:text-blue-600 [&_a]:underline"
          />
        )}

        {/* Word & Character Footer */}
        <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span>{sourceMode ? "HTML Source Mode" : "Visual WYSIWYG Mode"}</span>
          <span>
            {wordCount} words &bull; {plainText.length} characters
          </span>
        </div>
      </div>

      {helperText && <p className="text-xs text-slate-500 mt-1">{helperText}</p>}

      <MediaPickerModal
        isOpen={isMediaOpen}
        onClose={() => setIsMediaOpen(false)}
        defaultFolder="cms"
        onSelect={(url) => {
          setIsMediaOpen(false);
          exec(
            "insertHTML",
            `<img src="${url}" alt="PrimeRides" style="max-width:100%;height:auto;border-radius:12px;margin:10px 0;" />`
          );
        }}
      />
    </div>
  );
}

function ToolbarBtn({
  children,
  onClick,
  disabled,
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  title: string;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      className="px-2 py-1 text-[11px] font-semibold rounded-md bg-white border border-slate-200 text-slate-700 hover:bg-amber-50 hover:border-amber-300 hover:text-amber-900 disabled:opacity-40 transition-colors"
    >
      {children}
    </button>
  );
}
