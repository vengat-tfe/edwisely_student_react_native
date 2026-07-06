// ─────────────────────────────────────────────────────────────────────────────
// NetworkMonitorGuard.ts — Intercepts fetch/XMLHttpRequest to flag AI API calls
// ─────────────────────────────────────────────────────────────────────────────

import { NativeModules, NativeEventEmitter } from 'react-native';
import { violationBus } from '../utils/ViolationEventBus';
import { AI_API_DOMAINS, ExamGuardConfig } from '../types';

const { ExamGuardNative } = NativeModules;

const g = globalThis as any;

export class NetworkMonitorGuard {
  private config: ExamGuardConfig;
  private originalFetch: typeof fetch | null = null;
  private originalXHR: any = null;
  private nativeEventSubscriptions: Array<{ remove: () => void }> = [];

  constructor(config: ExamGuardConfig) {
    this.config = config;
  }

  start(): void {
    this.patchGlobalFetch();
    this.patchXMLHttpRequest();
    this.listenForNativeNetworkEvents();
  }

  stop(): void {
    this.restoreGlobalFetch();
    this.restoreXMLHttpRequest();
    this.nativeEventSubscriptions.forEach((s) => s.remove());
    this.nativeEventSubscriptions = [];
  }

  private getAllBlockedDomains(): string[] {
    return [...AI_API_DOMAINS, ...(this.config.blockedDomains ?? [])];
  }

  private isDomainBlocked(url: string): { blocked: boolean; domain: string | null } {
    for (const domain of this.getAllBlockedDomains()) {
      if (url.includes(domain)) {
        return { blocked: true, domain };
      }
    }
    return { blocked: false, domain: null };
  }

  // ── Patch global fetch ───────────────────────────────────────────────────

  private patchGlobalFetch(): void {
    if (!g.fetch) return;

    this.originalFetch = g.fetch;
    const guard = this;
    const savedOriginal = this.originalFetch!;

    g.fetch = function patchedFetch(
      input: RequestInfo | URL,
      init?: RequestInit
    ): Promise<Response> {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
          ? input.href
          : (input as Request).url;

      const { blocked, domain } = guard.isDomainBlocked(url);

      if (blocked) {
        violationBus.emit(
          'AI_API_CALL_DETECTED',
          `AI API request intercepted: ${domain}`,
          { url, method: init?.method ?? 'GET' },
          'critical'
        );
        return Promise.resolve(
          new Response(JSON.stringify({ error: 'Blocked during exam' }), {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }

      return savedOriginal.call(this, input as RequestInfo, init);
    };
  }

  private restoreGlobalFetch(): void {
    if (this.originalFetch) {
      g.fetch = this.originalFetch;
      this.originalFetch = null;
    }
  }

  // ── Patch XMLHttpRequest ─────────────────────────────────────────────────

  private patchXMLHttpRequest(): void {
    if (!g.XMLHttpRequest) return;

    this.originalXHR = g.XMLHttpRequest;
    const OriginalXHR = this.originalXHR;
    const guard = this;

    g.XMLHttpRequest = class PatchedXHR extends OriginalXHR {
      open(method: string, url: string, ...rest: unknown[]) {
        const { blocked, domain } = guard.isDomainBlocked(url);
        if (blocked) {
          violationBus.emit(
            'AI_API_CALL_DETECTED',
            `AI API XHR intercepted: ${domain}`,
            { url, method },
            'critical'
          );
          super.open(method, 'about:blank');
          return;
        }
        super.open(method, url, ...rest);
      }
    };
  }

  private restoreXMLHttpRequest(): void {
    if (this.originalXHR) {
      g.XMLHttpRequest = this.originalXHR;
      this.originalXHR = null;
    }
  }

  // ── Native-level network monitor ─────────────────────────────────────────

  private listenForNativeNetworkEvents(): void {
    if (!ExamGuardNative) return;

    const emitter = new NativeEventEmitter(ExamGuardNative);

    const netSub = emitter.addListener('onSuspiciousNetworkCall', (event) => {
      const { url, packageName } = event ?? {};
      violationBus.emit(
        'AI_API_CALL_DETECTED',
        `Suspicious network call from ${packageName ?? 'unknown app'}: ${url}`,
        event,
        'critical'
      );
    });

    this.nativeEventSubscriptions.push(netSub);

    if (ExamGuardNative.startNetworkMonitor) {
      ExamGuardNative.startNetworkMonitor(this.getAllBlockedDomains());
    }
  }
}