// buildEditorHtml() → the single self-contained WebView document behind
// <RichTextEditor />. Froala (its JS/CSS vendored + passed in) runs with its own
// toolbar hidden; a custom mobile toolbar styled 1:1 with the Objective Assessment
// prototype (.fr-box / .fr-toolbar / .fr-editor) drives it through Froala's JS API.
//
// Layout: a compact primary row (B/I/U · list · align · "more") that matches the
// prototype, and a "more" toggle that expands the FULL Froala toolset (strike,
// super/sub, colours, fonts, insert image/link/table/video, code view, …). The RN
// side talks to the page only through window.__rte and postMessage — see bridge.ts.
import type { RichTextEditorTokens } from './types';

export interface BuildEditorHtmlOptions {
  /** Vendored Froala engine (read from bundled assets — see assets.ts). */
  froalaJs: string;
  froalaCss: string;
  tokens?: RichTextEditorTokens;
  placeholder?: string;
  /** Content present at mount. Injected into #editor so Froala adopts it on init. */
  initialHtml?: string;
  /** Empty ⇒ Froala trial mode (attribution shown). */
  licenseKey?: string;
  /** True ⇒ image tool asks RN to pick (EVENT:image-request); false ⇒ WebView file input. */
  hasNativeImagePicker?: boolean;
  /** Toolbar action ids to omit (e.g. 'sheet:video', 'codeView'). Empty groups collapse. */
  hiddenTools?: string[];
  /** Focus the editing area once Froala initializes (tap-to-edit mounts). */
  autoFocus?: boolean;
}

/** Neutral fallback palette so the component renders standalone without tokens. */
const DEFAULT_TOKENS: RichTextEditorTokens = {
  colors: {
    surface: '#FFFFFF',
    surfaceAlt: '#F5F3EE',
    ink: '#161614',
    ink2: '#33332E',
    muted: '#6A6A65',
    mutedSoft: '#6E6E68',
    line: '#E5E2DB',
    chip: '#F5F3EE',
    primary: '#2D3B5F',
    primarySoft: '#EEEFF2',
    primaryBorder: '#9FA3AC',
  },
  boxRadius: 11,
  fontSizePx: 14,
};

export function buildEditorHtml(opts: BuildEditorHtmlOptions): string {
  const t = opts.tokens ?? DEFAULT_TOKENS;
  const c = t.colors;
  const boxRadius = t.boxRadius ?? 11;
  const fontSizePx = t.fontSizePx ?? 14;
  const lineHeightPx = Math.round(fontSizePx * 1.6);

  const RN_CONFIG = {
    placeholder: opts.placeholder ?? 'Start writing…',
    licenseKey: opts.licenseKey ?? '',
    nativeImage: !!opts.hasNativeImagePicker,
    hidden: opts.hiddenTools ?? [],
    autoFocus: !!opts.autoFocus,
  };

  // `</script>` inside the minified Froala JS would prematurely close our inline
  // <script>; neutralise it. (CSS can't contain `</style>`, so it needs no guard.)
  const froalaJs = opts.froalaJs.replace(/<\/script>/gi, '<\\/script>');
  const froalaCss = opts.froalaCss;
  const initialHtml = opts.initialHtml ?? '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
<style>${froalaCss}</style>
<style>
  :root{
    --surface:${c.surface}; --surfaceAlt:${c.surfaceAlt}; --ink:${c.ink}; --ink2:${c.ink2};
    --muted:${c.muted}; --mutedSoft:${c.mutedSoft}; --line:${c.line}; --chip:${c.chip};
    --primary:${c.primary}; --primarySoft:${c.primarySoft}; --primaryBorder:${c.primaryBorder};
    --boxRadius:${boxRadius}px; --contentSize:${fontSizePx}px; --contentLine:${lineHeightPx}px;
    --font:system-ui,-apple-system,'Roboto','Segoe UI',sans-serif;
  }
  *{ box-sizing:border-box; -webkit-tap-highlight-color:transparent; }
  html,body{ margin:0; padding:0; height:100%; background:var(--surface); font-family:var(--font); color:var(--ink); -webkit-text-size-adjust:100%; }
  body{ display:flex; }

  /* ── Container (.fr-box in the prototype) ─────────────────────────── */
  .rte{ display:flex; flex-direction:column; width:100%; height:100%; background:var(--surface); border:1px solid var(--line); border-radius:var(--boxRadius); overflow:hidden; }
  .rte.focused{ border-color:var(--primaryBorder); }

  /* ── Toolbar ──────────────────────────────────────────────────────── */
  .rte-tb{ flex:none; display:flex; align-items:center; gap:2px; padding:5px 6px; background:var(--surfaceAlt); border-bottom:1px solid var(--line); }
  .rte-tb2{ flex:none; display:none; flex-wrap:wrap; align-items:center; gap:2px; padding:6px 6px; background:var(--surface); border-bottom:1px solid var(--line); }
  .rte-tb2.show{ display:flex; }
  .rte-grp{ display:flex; align-items:center; gap:2px; }
  .rte-sep{ width:1px; height:18px; background:var(--line); margin:0 4px; flex-shrink:0; }
  .rte-btn{ min-width:29px; height:29px; padding:0 6px; border:none; border-radius:5px; background:transparent; color:var(--ink2); font-family:var(--font); font-size:13px; display:inline-flex; align-items:center; justify-content:center; line-height:1; }
  .rte-btn:active{ background:var(--chip); }
  .rte-btn.on{ background:var(--primarySoft); color:var(--primary); }
  .rte-btn sup,.rte-btn sub{ font-size:8px; }
  .rte-btn svg{ width:14px; height:14px; display:block; }
  .rte-btn b,.rte-btn i,.rte-btn u,.rte-btn s{ font-size:13px; }
  .rte-more{ margin-left:auto; }

  /* ── Editing area (.fr-editor in the prototype) ───────────────────── */
  .rte-content{ flex:1; min-height:0; overflow:auto; -webkit-overflow-scrolling:touch; }
  .fr-toolbar,.fr-second-toolbar,.fr-newline{ display:none !important; }
  .fr-wrapper{ border:none !important; box-shadow:none !important; }
  .fr-box.fr-basic{ border:none; }
  .fr-box.fr-basic .fr-element{ font-family:var(--font); font-size:var(--contentSize); line-height:var(--contentLine); color:var(--ink); padding:11px 12px; min-height:96px; overflow-wrap:anywhere; }
  .fr-box.fr-basic .fr-element.fr-empty:before{ color:var(--mutedSoft); font-style:normal; }
  /* Editor images render as a SMALL preview so a big picture fits the short editor.
     Tapping one shows a floating × (#imgx) to remove it. */
  .fr-box.fr-basic .fr-element img{ max-width:120px; max-height:96px; width:auto; height:auto; border:1px solid var(--line); border-radius:8px; vertical-align:middle; }
  .fr-element.fr-view ul,.fr-element.fr-view ol{ margin:6px 0 6px 20px; }
  .fr-element.fr-view b,.fr-element.fr-view strong{ font-weight:700; }
  .fr-element.fr-view table td{ border:1px solid var(--line); padding:6px; }
  .fr-element.fr-view blockquote{ border-left:3px solid var(--line); padding-left:12px; color:var(--muted); margin-left:0; }
  .fr-element.fr-view pre{ background:var(--surfaceAlt); padding:10px; border-radius:8px; font-size:13px; }

  /* Tool pickers (colour / size / font / paragraph / link / table) are rendered
     NATIVELY on the RN side — the WebView is too short to show an in-page sheet
     without clipping — so no in-page sheet chrome lives here. */
  #imgx{ position:fixed; display:none; z-index:60; width:22px; height:22px; padding:0; border:none; border-radius:11px; background:rgba(20,20,18,0.78); color:#fff; font-size:15px; line-height:22px; text-align:center; box-shadow:0 1px 4px rgba(20,20,18,0.35); }
  #fatal{ display:none; padding:14px; color:#B83A2A; font-size:13px; line-height:1.5; }
</style>
</head>
<body>
  <div class="rte" id="rte">
    <div class="rte-tb" id="tb"></div>
    <div class="rte-tb2" id="tb2"></div>
    <div class="rte-content"><div id="editor">${initialHtml}</div></div>
  </div>
  <div id="fatal"></div>
  <button id="imgx" type="button" aria-label="Remove image">&times;</button>

  <script>${froalaJs}</script>
  <script>
  (function(){
    var RN=${JSON.stringify(RN_CONFIG)};
    var editor=null, moreOn=false, curBtns={};
    /* Actions the consumer chose to hide (RN.hidden) → drop those buttons, and any
       group they leave empty, so no dangling separator remains. */
    var HIDDEN={}; (RN.hidden||[]).forEach(function(a){ HIDDEN[a]=1; });
    function filterModel(model){
      return model.map(function(sec){
        return { grp: sec.grp.filter(function(it){ return !HIDDEN[it[2]]; }) };
      }).filter(function(sec){ return sec.grp.length>0; });
    }

    function post(t,p){ try{ if(window.ReactNativeWebView&&window.ReactNativeWebView.postMessage){ window.ReactNativeWebView.postMessage(JSON.stringify({type:t,payload:p||{}})); } }catch(e){} }
    window.onerror=function(m,s,l,col){ post('ERROR',{message:String(m)+' @'+l+':'+col}); return false; };
    function $(id){ return document.getElementById(id); }
    function fatal(m){ var el=$('fatal'); if(el){ el.style.display='block'; el.textContent=m; } post('ERROR',{message:m}); }

    /* Feather-style icons (viewBox 0 0 24 24) — transcribed from the prototype's set. */
    function ic(inner,w){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(w||1.7)+'" stroke-linecap="round" stroke-linejoin="round">'+inner+'</svg>'; }
    var ICO={
      list: ic('<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>'),
      alignLeft: ic('<line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="13" y2="12"/><line x1="4" y1="18" x2="17" y2="18"/>'),
      alignCenter: ic('<line x1="4" y1="6" x2="20" y2="6"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="5" y1="18" x2="19" y2="18"/>'),
      alignRight: ic('<line x1="4" y1="6" x2="20" y2="6"/><line x1="11" y1="12" x2="20" y2="12"/><line x1="7" y1="18" x2="20" y2="18"/>'),
      alignJustify: ic('<line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/>'),
      indent: ic('<polyline points="3 8 7 12 3 16"/><line x1="11" y1="6" x2="21" y2="6"/><line x1="11" y1="12" x2="21" y2="12"/><line x1="11" y1="18" x2="21" y2="18"/>'),
      outdent: ic('<polyline points="7 8 3 12 7 16"/><line x1="11" y1="6" x2="21" y2="6"/><line x1="11" y1="12" x2="21" y2="12"/><line x1="11" y1="18" x2="21" y2="18"/>'),
      undo: ic('<polyline points="9 14 4 9 9 4"/><path d="M20 20v-5a4 4 0 0 0-4-4H4"/>'),
      redo: ic('<polyline points="15 14 20 9 15 4"/><path d="M4 20v-5a4 4 0 0 1 4-4h12"/>'),
      eraser: ic('<path d="M4 15l6 6h9"/><path d="M14 4l6 6-9 9-6-6z"/>'),
      more: ic('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',0.5),
      quote: ic('<path d="M6 17h3l2-4V7H5v6h3zM14 17h3l2-4V7h-6v6h3z"/>',1.4),
      color: ic('<path d="M12 3l4 9M12 3L8 12M9 9h6"/><line x1="5" y1="20" x2="19" y2="20"/>'),
      highlight: ic('<path d="M9 11l-4 4v3h3l4-4"/><path d="M14 6l4 4-6 6-4-4z"/>'),
      size: ic('<path d="M4 7V5h9v2M8.5 5v13M6 18h5"/><path d="M14 12V11h6v1M16.5 11v7M15 18h3"/>',1.5),
      font: ic('<path d="M4 20l5-14 5 14M6 15h6"/><path d="M15 20l3-9 3 9M16 17h4"/>',1.5),
      lineh: ic('<line x1="9" y1="6" x2="21" y2="6"/><line x1="9" y1="12" x2="21" y2="12"/><line x1="9" y1="18" x2="21" y2="18"/><polyline points="4 8 4 4 6 4"/><polyline points="4 16 4 20 6 20"/>'),
      link: ic('<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',1.6),
      image: ic('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',1.6),
      table: ic('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',1.6),
      video: ic('<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m22 8-6 4 6 4V8z"/>',1.6),
      hr: ic('<line x1="3" y1="12" x2="21" y2="12"/><line x1="6" y1="7" x2="18" y2="7" opacity="0.4"/><line x1="6" y1="17" x2="18" y2="17" opacity="0.4"/>'),
      code: ic('<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',1.6),
      codeview: ic('<path d="M7 8l-4 4 4 4M17 8l4 4-4 4M13 5l-2 14"/>',1.6),
      heading: ic('<path d="M6 4v16M18 4v16M6 12h12"/>',1.6)
    };
    function g(inner){ return inner; } /* text glyph passthrough */

    /* Toolbar model: [label, icon-or-glyph HTML, action, isText]. */
    var PRIMARY=[
      {grp:[['Bold','<b>B</b>','bold',1],['Italic','<i>I</i>','italic',1],['Underline','<u>U</u>','underline',1]]},
      {grp:[['Bullet list',ICO.list,'formatUL'],['Align left',ICO.alignLeft,'align:left'],['Align centre',ICO.alignCenter,'align:center']]}
    ];
    var MORE=[
      {grp:[['Strikethrough','<s>S</s>','strikeThrough',1],['Superscript','x<sup>2</sup>','superscript',1],['Subscript','x<sub>2</sub>','subscript',1]]},
      {grp:[['Numbered list','1.','formatOL',1],['Align right',ICO.alignRight,'align:right'],['Justify',ICO.alignJustify,'align:justify']]},
      {grp:[['Undo',ICO.undo,'undo'],['Redo',ICO.redo,'redo'],['Clear formatting','Tx','clearFormatting',1]]},
      {grp:[['Text colour',ICO.color,'sheet:textColor'],['Highlight',ICO.highlight,'sheet:backColor'],['Font size',ICO.size,'sheet:fontSize'],['Font',ICO.font,'sheet:fontFamily'],['Line height',ICO.lineh,'sheet:lineHeight'],['Paragraph style',ICO.heading,'sheet:paragraphFormat']]},
      {grp:[['Quote',ICO.quote,'quote'],['Indent',ICO.indent,'indent'],['Outdent',ICO.outdent,'outdent']]},
      {grp:[['Link',ICO.link,'sheet:link'],['Image',ICO.image,'image'],['Table',ICO.table,'sheet:table'],['Video',ICO.video,'sheet:video'],['Divider',ICO.hr,'insertHR'],['Code block',ICO.code,'codeBlock'],['HTML',ICO.codeview,'codeView']]}
    ];
    /* highlightable action -> queryCommandState name */
    var QMAP={ bold:'bold', italic:'italic', underline:'underline', strikeThrough:'strikeThrough', subscript:'subscript', superscript:'superscript', formatUL:'insertUnorderedList', formatOL:'insertOrderedList', 'align:left':'justifyLeft', 'align:center':'justifyCenter', 'align:right':'justifyRight', 'align:justify':'justifyFull' };

    function mkBtn(item){
      var b=document.createElement('button'); b.className='rte-btn'; b.type='button';
      b.title=item[0]; b.setAttribute('aria-label',item[0]); b.innerHTML=item[1];
      b.addEventListener('click', function(){ handle(item[2]); });
      curBtns[item[2]]=b; return b;
    }
    function mkRows(container, model, withMore){
      container.innerHTML=''; if(withMore){ /* curBtns reset by full render */ }
      model.forEach(function(section, si){
        if(si>0){ var sp=document.createElement('span'); sp.className='rte-sep'; container.appendChild(sp); }
        var grp=document.createElement('div'); grp.className='rte-grp';
        section.grp.forEach(function(it){ grp.appendChild(mkBtn(it)); });
        container.appendChild(grp);
      });
    }
    function renderToolbar(){
      curBtns={};
      mkRows($('tb'), filterModel(PRIMARY), true);
      /* trailing "more" toggle, pushed to the right */
      var sp=document.createElement('span'); sp.className='rte-sep'; $('tb').appendChild(sp);
      var more=document.createElement('button'); more.type='button'; more.className='rte-btn rte-more'+(moreOn?' on':'');
      more.title='More options'; more.setAttribute('aria-label','More options'); more.innerHTML=ICO.more;
      more.addEventListener('click', function(){ moreOn=!moreOn; $('tb2').classList.toggle('show', moreOn); more.classList.toggle('on', moreOn); });
      $('tb').appendChild(more);
      mkRows($('tb2'), filterModel(MORE), false);
      refreshToolbar();
    }

    /* ── Active-state highlighting (mirror the caret's formatting) ── */
    function qcs(cmd){ try{ return document.queryCommandState(cmd); }catch(e){ return false; } }
    function blockTag(){
      var el; try{ el=editor.selection.element(); }catch(e){ return ''; }
      var b=el; while(b&&b!==editor.el&&!/^(H1|H2|H3|H4|PRE|BLOCKQUOTE|LI|P)$/.test((b.tagName||''))){ b=b.parentNode; }
      return (b&&b.tagName||'').toUpperCase();
    }
    function refreshToolbar(){
      if(!editor) return; var tag=blockTag();
      Object.keys(curBtns).forEach(function(act){
        var on=false;
        if(QMAP[act]) on=qcs(QMAP[act]);
        else if(act==='quote') on=(tag==='BLOCKQUOTE');
        else if(act==='sheet:paragraphFormat') on=/^H[1-4]$/.test(tag);
        curBtns[act].classList.toggle('on', !!on);
      });
    }

    /* ── Command dispatch ── */
    function finish(){ post('CHANGE',{html: editor?editor.html.get():''}); refreshToolbar(); }
    function handle(act){
      if(!editor){ return; }
      try{
        if(act.indexOf('sheet:')===0){
          /* Save the caret/selection NOW (before the native sheet steals focus), then
             ask RN to open the matching native picker. RN replies via __rte.toolSheet. */
          try{ editor.selection.save(); }catch(e){}
          post('EVENT',{name:'sheet', kind:act.slice(6)});
          return;
        }
        if(act.indexOf('align:')===0){ editor.align.apply(act.slice(6)); return finish(); }
        switch(act){
          case 'bold': case 'italic': case 'underline': case 'strikeThrough':
          case 'subscript': case 'superscript': case 'formatUL': case 'formatOL':
          case 'indent': case 'outdent': case 'quote': case 'clearFormatting':
          case 'insertHR': case 'undo': case 'redo':
            editor.commands.exec(act); break;
          case 'image': doImage(); return;
          case 'codeBlock': editor.paragraphFormat.apply('PRE'); break;
          case 'codeView': editor.codeView.toggle(); break;
          default: editor.commands.exec(act);
        }
        finish();
      }catch(e){ post('ERROR',{message:act+': '+(e&&e.message)}); }
    }
    function apply(kind,val){
      try{
        if(kind==='textColor'){ editor.colors.text(val); }
        else if(kind==='backColor'){ editor.colors.background(val); }
        else if(kind==='fontSize'){ editor.fontSize.apply(val); }
        else if(kind==='fontFamily'){ editor.fontFamily.apply(val); }
        else if(kind==='lineHeight'){ editor.lineHeight.apply(val); }
        else if(kind==='paragraphFormat'){ editor.paragraphFormat.apply(val); }
        finish();
      }catch(e){ post('ERROR',{message:kind+': '+(e&&e.message)}); }
    }

    /* ── Image: native RN picker (preferred) or WebView file input ── */
    var fileInput;
    function doImage(){
      if(RN.nativeImage){ try{ editor.selection.save(); }catch(e){} post('EVENT',{name:'image-request'}); return; }
      if(!fileInput){
        fileInput=document.createElement('input'); fileInput.type='file'; fileInput.accept='image/*'; fileInput.style.display='none'; document.body.appendChild(fileInput);
        fileInput.addEventListener('change', function(){
          var f=fileInput.files&&fileInput.files[0]; if(!f) return;
          var r=new FileReader();
          r.onload=function(e){ insertImageSrc(e.target.result); };
          r.readAsDataURL(f); fileInput.value='';
        });
      }
      fileInput.click();
    }
    function insertImageSrc(src){
      try{ editor.selection.restore(); }catch(e){}
      try{ editor.image.insert(src, null, null, editor.image.get()); finish(); setTimeout(syncImgX, 60); }
      catch(err){ post('ERROR',{message:'image:'+(err&&err.message)}); }
    }

    /* ── Insert helpers (driven by the RN-side native tool-sheets via __rte.toolSheet).
       The caret was saved when the toolbar button was tapped; restore it before we
       mutate so the change lands where the user was, not at the document end. ── */
    function insertLinkVal(url, text){
      if(!url){ return; }
      try{ editor.selection.restore(); }catch(e){}
      try{ editor.link.insert(url, text||url, {target:'_blank'}); finish(); }
      catch(e){ post('ERROR',{message:'link:'+(e&&e.message)}); }
    }
    function insertTable(rows,cols){
      try{ editor.selection.restore(); }catch(e){}
      var h='<table style="width:100%;border-collapse:collapse;">';
      for(var r=0;r<rows;r++){ h+='<tr>'; for(var col=0;col<cols;col++){ h+='<td>&nbsp;</td>'; } h+='</tr>'; }
      h+='</table><p><br></p>';
      try{ editor.html.insert(h); finish(); }catch(e){ post('ERROR',{message:'table:'+(e&&e.message)}); }
    }

    /* Preserve editor selection/focus when tapping toolbar chrome or the image × (so
       the × tap doesn't blur the editor and clear the pending image before removal). */
    document.addEventListener('mousedown', function(e){
      var el=e.target;
      if(el&&el.closest&&(el.closest('.rte-tb')||el.closest('.rte-tb2')||el.closest('#imgx'))&&el.tagName!=='INPUT'){ e.preventDefault(); }
    }, true);

    /* ── Editor images: small preview + a floating × to remove ──
       Selecting an image (Froala tracks it via image.get()) parks a small × at its
       top-right; tapping the × deletes it. Driven off Froala's selection rather than a
       raw click, because on mobile Froala consumes the image tap. Froala's own image
       popup/resizer are disabled in init — they'd be clipped by the short editor. */
    var selImg=null;
    function positionImgX(img){
      var x=$('imgx'); if(!x||!img) return;
      var r=img.getBoundingClientRect();
      x.style.left=(r.right-11)+'px'; x.style.top=(r.top-11)+'px'; x.style.display='block';
    }
    function hideImgX(){ selImg=null; var x=$('imgx'); if(x){ x.style.display='none'; } }
    function syncImgX(){
      try{
        var g=editor&&editor.image&&editor.image.get&&editor.image.get();
        var img=g&&g.length?g[0]:null;
        if(img){ selImg=img; positionImgX(img); } else { hideImgX(); }
      }catch(e){ hideImgX(); }
    }
    if($('imgx')){
      $('imgx').addEventListener('click', function(e){
        e.preventDefault(); e.stopPropagation();
        if(selImg){
          var n=selImg, w=selImg.closest&&selImg.closest('.fr-img-space-wrap, .fr-img-wrap');
          if(w){ n=w; }
          if(n.parentNode){ n.parentNode.removeChild(n); }
        }
        hideImgX(); finish();
      });
    }
    /* The × is positioned against the viewport, so hide it once the content scrolls. */
    document.addEventListener('scroll', hideImgX, true);

    /* ── Init ── */
    function initEditor(){
      if(typeof FroalaEditor==='undefined'){ fatal('Editor engine failed to load.'); return; }
      var opts={
        attribution: !RN.licenseKey,
        toolbarButtons:[], toolbarInline:false, charCounterCount:false,
        /* Froala's Quick Insert plugin (in the pkgd bundle, ON by default) draws a floating
           button beside the caret on every empty line, offering image / video / table /
           lists. Our custom toolbar is the editor's only UI — and Quick Insert ignores
           hiddenTools, so it re-exposed tools a consumer deliberately hid (e.g. image +
           video in Projects). Off. */
        quickInsertEnabled:false,
        placeholderText: RN.placeholder, imageDefaultWidth:0, imagePaste:true,
        /* We render our own small preview + × remove; Froala's resize handles and
           edit popup would be clipped by the short editor, so turn them off. */
        imageResize:false, imageEditButtons:[], imageMove:false,
        events:{
          'initialized':function(){ editor=this; post('READY',{version:(FroalaEditor&&FroalaEditor.VERSION)||'?'}); refreshToolbar(); if(RN.autoFocus){ try{ editor.events.focus(); }catch(e){} } },
          'contentChanged':function(){ post('CHANGE',{html: editor.html.get()}); syncImgX(); },
          'click':function(){ refreshToolbar(); syncImgX(); },
          'keyup':function(){ post('CHANGE',{html: editor.html.get()}); refreshToolbar(); syncImgX(); },
          'focus':function(){ $('rte').classList.add('focused'); refreshToolbar(); post('FOCUS',{}); },
          'blur':function(){ $('rte').classList.remove('focused'); hideImgX(); post('BLUR',{}); }
        }
      };
      if(RN.licenseKey){ opts.key=RN.licenseKey; }
      try{ new FroalaEditor('#editor', opts); }catch(e){ fatal('Editor init error: '+(e&&e.message)); }
    }

    /* ── RN -> Web command surface ── */
    window.__rte={
      getHtml:function(id){ try{ post('HTML',{requestId:id, html: editor?editor.html.get():''}); }catch(e){} },
      setHtml:function(h){ try{ editor.html.set(h||''); refreshToolbar(); }catch(e){} },
      focus:function(){ try{ editor.events.focus(); }catch(e){} },
      /* Resign the contenteditable's focus so the OS keyboard dismisses. Froala has no
         programmatic blur; blur the active element (the .fr-element when focused). */
      blur:function(){ try{ if(document.activeElement&&document.activeElement.blur){ document.activeElement.blur(); } }catch(e){} try{ var fe=document.querySelector('.fr-element'); if(fe&&fe.blur){ fe.blur(); } }catch(e){} },
      exec:function(cmd,val){ try{ if(val!=null){ editor.commands.exec(cmd,val); } else { editor.commands.exec(cmd); } finish(); }catch(e){ post('ERROR',{message:'exec:'+(e&&e.message)}); } },
      insertImage:function(uri){ if(uri){ insertImageSrc(uri); } },
      /* Result from a native tool-sheet. link → (url,text); table → (rows,cols);
         everything else (colour/size/font/line-height/paragraph) → apply(kind,value). */
      toolSheet:function(kind,val,extra){
        try{
          if(kind==='link'){ insertLinkVal(val, extra); }
          else if(kind==='table'){ insertTable(Number(val), Number(extra)); }
          else { try{ editor.selection.restore(); }catch(e){} apply(kind, val); }
          try{ editor.events.focus(); }catch(e){}
        }catch(e){ post('ERROR',{message:'toolSheet:'+(e&&e.message)}); }
      },
      /* Tool sheets are native (RN-managed) now — nothing to close inside the page. */
      closeOverlay:function(){}
    };

    renderToolbar();
    initEditor();
  })();
  true;
  </script>
</body>
</html>`;
}
