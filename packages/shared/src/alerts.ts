export type AlertSeverity = 'critical' | 'warning' | 'info'

export interface AlertItem {
  key: string
  type: string
  severity: AlertSeverity
  title: string
  message: string
  driverId?: string | null
  count?: number
  since?: string | null
}

export const ALERT_SEVERITY_LABEL: Record<AlertSeverity, string> = { critical: 'Critique', warning: 'À surveiller', info: 'Information' }
