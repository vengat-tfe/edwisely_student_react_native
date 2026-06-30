// ─────────────────────────────────────────────────────────────────────────────
// ViolationBanner.tsx — Optional UI component showing real-time violation alerts
//
// Drop inside your exam screen to show students when a violation is flagged.
// Usage: <ViolationBanner /> (reads from ExamContext automatically)
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useExamSession } from './context/ExamContext';
import { Violation, ViolationSeverity } from './types';

const SEVERITY_COLORS: Record<ViolationSeverity, string> = {
  low: '#F59E0B',
  medium: '#F97316',
  high: '#EF4444',
  critical: '#7C3AED',
};

const SEVERITY_LABELS: Record<ViolationSeverity, string> = {
  low: 'Notice',
  medium: 'Warning',
  high: 'Alert',
  critical: '⚠ Critical Violation',
};

interface ViolationBannerProps {
  /** Duration in ms before the banner auto-dismisses (default: 4000) */
  autoDismissMs?: number;
  /** Show a running count of all violations */
  showCount?: boolean;
}

export function ViolationBanner({
  autoDismissMs = 4000,
  showCount = true,
}: ViolationBannerProps): React.JSX.Element | null {
  const { violations, criticalCount } = useExamSession();
  const [currentAlert, setCurrentAlert] = useState<Violation | null>(null);
  const translateY = useRef(new Animated.Value(-100)).current;
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastShownId = useRef<string | null>(null);

  const dismissBanner = useCallback(() => {
    Animated.timing(translateY, {
      toValue: -120,
      duration: 250,
      useNativeDriver: true,
    }).start(() => setCurrentAlert(null));
  }, [translateY]);

  // Show banner when a new violation arrives
  useEffect(() => {
    if (violations.length === 0) return;
    const latest = violations[violations.length - 1];
    if (latest.id === lastShownId.current) return;

    lastShownId.current = latest.id;
    setCurrentAlert(latest);

    // Animate in
    Animated.spring(translateY, {
      toValue: 0,
      useNativeDriver: true,
      tension: 100,
      friction: 8,
    }).start();

    // Auto-dismiss
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    dismissTimer.current = setTimeout(dismissBanner, autoDismissMs);
  }, [violations, autoDismissMs, dismissBanner, translateY]);

  if (!currentAlert) return null;

  const color = SEVERITY_COLORS[currentAlert.severity];
  const label = SEVERITY_LABELS[currentAlert.severity];

  return (
    <Animated.View
      style={[styles.container, { borderLeftColor: color, transform: [{ translateY }] }]}
    >
      <View style={styles.header}>
        <Text style={[styles.severityLabel, { color }]}>{label}</Text>
        {showCount && violations.length > 1 && (
          <Text style={styles.count}>{violations.length} total violations</Text>
        )}
        <TouchableOpacity onPress={dismissBanner} style={styles.dismissButton}>
          <Text style={styles.dismissText}>✕</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.description} numberOfLines={2}>
        {currentAlert.description}
      </Text>
      {criticalCount > 0 && (
        <Text style={styles.warningFooter}>
          {criticalCount} critical violation{criticalCount > 1 ? 's' : ''} recorded. 
          This exam may be flagged for review.
        </Text>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: '#1a1a2e',
    borderLeftWidth: 4,
    paddingHorizontal: 16,
    paddingVertical: 12,
    zIndex: 9999,
    elevation: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  severityLabel: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    flex: 1,
  },
  count: {
    fontSize: 11,
    color: '#94A3B8',
    marginRight: 8,
  },
  dismissButton: {
    padding: 4,
  },
  dismissText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '600',
  },
  description: {
    color: '#E2E8F0',
    fontSize: 13,
    lineHeight: 18,
  },
  warningFooter: {
    color: '#F87171',
    fontSize: 11,
    marginTop: 6,
    fontStyle: 'italic',
  },
});
