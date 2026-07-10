// ─────────────────────────────────────────────────────────────────────────────
// ExamScreen.example.tsx
// Full integration example showing how to wire react-native-exam-guard
// into an existing React Native exam application
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import {
  ExamSessionGuard,
  ViolationBanner,
  useExamSession,
  ViolationReport,
  Violation,
} from 'react-native-exam-guard';

// ── Inner exam content — uses the useExamSession hook ────────────────────────

function ExamContent(): React.JSX.Element {
  const { violations, criticalCount, submitExam, session } = useExamSession();

  const handleSubmit = useCallback(() => {
    if (criticalCount > 0) {
      Alert.alert(
        'Exam Submission',
        `${criticalCount} critical violation(s) were detected during this exam. ` +
        'Your submission will include a detailed security report.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Submit Anyway',
            style: 'destructive',
            onPress: () => {
              const report = submitExam();
              sendReportToServer(report);
            },
          },
        ]
      );
    } else {
      const report = submitExam();
      sendReportToServer(report);
    }
  }, [criticalCount, submitExam]);

  return (
    <View style={styles.screen}>
      {/* ViolationBanner sits at the top — floats above exam content */}
      <ViolationBanner autoDismissMs={5000} showCount />

      {/* Your exam questions here */}
      <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
        <Text style={styles.title}>Mock Examination</Text>
        <Text style={styles.subtitle}>
          This exam is being monitored. Do not leave this screen.
        </Text>

        {/* Security status bar (optional — shows violation count) */}
        <View style={styles.statusBar}>
          <View style={styles.statusDot} />
          <Text style={styles.statusText}>Exam in progress — security monitoring active</Text>
          {violations.length > 0 && (
            <Text style={styles.violationCount}>
              ⚠ {violations.length} flag{violations.length > 1 ? 's' : ''}
            </Text>
          )}
        </View>

        {/* ... exam questions go here ... */}
        <View style={styles.questionPlaceholder}>
          <Text style={styles.questionText}>Question 1: (your exam questions here)</Text>
        </View>
      </ScrollView>

      <TouchableOpacity style={styles.submitButton} onPress={handleSubmit}>
        <Text style={styles.submitText}>Submit Exam</Text>
      </TouchableOpacity>
    </View>
  );
}

// ── Outer wrapper — configures the guard ─────────────────────────────────────

export default function ExamScreen(): React.JSX.Element {
  const handleViolation = useCallback((violation: Violation) => {
    // Optional: send real-time violation events to your backend
    console.log('[ExamGuard] Violation:', violation.type, violation.severity);
    // fetch('/api/violations', { method: 'POST', body: JSON.stringify(violation) });
  }, []);

  const handleForceSubmit = useCallback((report: ViolationReport) => {
    // Called when autoSubmitOnViolations threshold is hit
    Alert.alert(
      'Exam Auto-Submitted',
      'Too many critical violations were detected. Your exam has been submitted automatically.'
    );
    sendReportToServer(report);
  }, []);

  return (
    <ExamSessionGuard
      examId="exam_2024_midterm_001"
      candidateId="student_42"
      config={{
        // Add extra apps to block beyond the built-in AI app list
        blockedApps: ['com.your.custom.blocked.app'],
        // Add extra domains to intercept
        blockedDomains: ['your-internal-ai-service.com'],
        // Auto-submit after 3 critical violations
        autoSubmitOnViolations: 3,
        // Real-time violation callback
        onViolation: handleViolation,
        // Force-submit callback
        onForceSubmit: handleForceSubmit,
      }}
    >
      <ExamContent />
    </ExamSessionGuard>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function sendReportToServer(report: ViolationReport): Promise<void> {
  try {
    await fetch('https://your-api.example.com/exam/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        examId: report.session.examId,
        candidateId: report.session.candidateId,
        startedAt: report.session.startedAt,
        submittedAt: report.session.submittedAt,
        violations: report.session.violations,
        summary: report.summary,
        criticalCount: report.criticalCount,
      }),
    });
  } catch (err) {
    console.error('Failed to submit exam report:', err);
  }
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 100 },
  title: { fontSize: 22, fontWeight: '700', color: '#0F172A', marginBottom: 4 },
  subtitle: { fontSize: 14, color: '#64748B', marginBottom: 20 },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    padding: 10,
    borderRadius: 8,
    marginBottom: 20,
    gap: 8,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22C55E' },
  statusText: { flex: 1, fontSize: 12, color: '#475569' },
  violationCount: { fontSize: 12, color: '#EF4444', fontWeight: '600' },
  questionPlaceholder: {
    backgroundColor: '#FFF',
    padding: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
    minHeight: 120,
  },
  questionText: { fontSize: 15, color: '#334155' },
  submitButton: {
    position: 'absolute',
    bottom: 24,
    left: 20,
    right: 20,
    backgroundColor: '#1E40AF',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  submitText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
});
