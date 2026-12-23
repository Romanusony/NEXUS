import type { DatabaseSync } from 'node:sqlite'

export interface Migration {
  version: number
  name: string
  up: (db: DatabaseSync) => void
}

export const migrations: Migration[] = [
  {
    version: 1,
    name: 'app_settings',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );
      `)
    }
  },
  {
    version: 2,
    name: 'projects_and_devices',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS project_types (
          id              TEXT PRIMARY KEY,
          version         INTEGER NOT NULL,
          name            TEXT NOT NULL,
          description     TEXT NOT NULL DEFAULT '',
          icon            TEXT NOT NULL,
          category        TEXT NOT NULL,
          definition_json TEXT NOT NULL,
          builtin         INTEGER NOT NULL DEFAULT 0,
          created_at      INTEGER NOT NULL,
          updated_at      INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS projects (
          id           TEXT PRIMARY KEY,
          type_id      TEXT NOT NULL REFERENCES project_types(id),
          name         TEXT NOT NULL,
          description  TEXT NOT NULL DEFAULT '',
          icon         TEXT NOT NULL DEFAULT 'cpu',
          config_json  TEXT NOT NULL DEFAULT '{}',
          created_at   INTEGER NOT NULL,
          updated_at   INTEGER NOT NULL,
          archived_at  INTEGER
        );

        CREATE TABLE IF NOT EXISTS devices (
          id              TEXT PRIMARY KEY,
          project_id      TEXT REFERENCES projects(id) ON DELETE SET NULL,
          name            TEXT NOT NULL,
          mqtt_client_id  TEXT NOT NULL UNIQUE,
          ip              TEXT,
          mac             TEXT,
          model           TEXT,
          firmware        TEXT,
          status          TEXT NOT NULL DEFAULT 'unknown',
          last_seen_at    INTEGER,
          last_state_json TEXT,
          created_at      INTEGER NOT NULL,
          updated_at      INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_devices_project ON devices(project_id);
        CREATE INDEX IF NOT EXISTS idx_devices_status ON devices(status);
        CREATE INDEX IF NOT EXISTS idx_projects_type ON projects(type_id);
      `)
    }
  },
  {
    version: 3,
    name: 'mqtt_command_log',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS command_log (
          id           TEXT PRIMARY KEY,
          device_id    TEXT REFERENCES devices(id) ON DELETE SET NULL,
          command      TEXT NOT NULL,
          status       TEXT NOT NULL CHECK (status IN ('pending', 'succeeded', 'failed')),
          created_at   INTEGER NOT NULL,
          completed_at INTEGER
        );
        CREATE INDEX IF NOT EXISTS idx_command_log_device_created
          ON command_log(device_id, created_at DESC);
      `)
    }
  },
  {
    version: 4,
    name: 'telemetry_history',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS telemetry_history (
          device_id   TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
          metric_key  TEXT NOT NULL,
          value       REAL NOT NULL,
          recorded_at INTEGER NOT NULL,
          PRIMARY KEY (device_id, metric_key, recorded_at)
        );
        CREATE INDEX IF NOT EXISTS idx_telemetry_history_device_time
          ON telemetry_history(device_id, recorded_at DESC);
      `)
    }
  },
  {
    version: 5,
    name: 'device_usb_transport',
    up: (db) => {
      db.exec(`
        ALTER TABLE devices ADD COLUMN transport TEXT NOT NULL DEFAULT 'mqtt' CHECK (transport IN ('mqtt', 'serial'));
        ALTER TABLE devices ADD COLUMN serial_port TEXT;
        ALTER TABLE devices ADD COLUMN serial_baud INTEGER;
        CREATE INDEX IF NOT EXISTS idx_devices_transport ON devices(transport);
      `)
    }
  },
  {
    version: 6,
    name: 'dashboards',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS dashboards (
          id          TEXT PRIMARY KEY,
          name        TEXT NOT NULL,
          is_default  INTEGER NOT NULL DEFAULT 0,
          project_id  TEXT REFERENCES projects(id) ON DELETE SET NULL,
          layout_json TEXT NOT NULL DEFAULT '[]',
          created_at  INTEGER NOT NULL,
          updated_at  INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_dashboards_project ON dashboards(project_id);
        CREATE INDEX IF NOT EXISTS idx_dashboards_default ON dashboards(is_default);
      `)
    }
  },
  {
    version: 7,
    name: 'alert_rules_and_events',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS alert_rules (
          id          TEXT PRIMARY KEY,
          device_id   TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
          metric_key  TEXT NOT NULL,
          operator    TEXT NOT NULL CHECK (operator IN ('gt', 'gte', 'lt', 'lte')),
          threshold   REAL NOT NULL,
          enabled     INTEGER NOT NULL DEFAULT 1,
          created_at  INTEGER NOT NULL,
          updated_at  INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_alert_rules_device ON alert_rules(device_id);

        CREATE TABLE IF NOT EXISTS alert_events (
          id           TEXT PRIMARY KEY,
          rule_id      TEXT NOT NULL REFERENCES alert_rules(id) ON DELETE CASCADE,
          device_id    TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
          metric_key   TEXT NOT NULL,
          operator     TEXT NOT NULL,
          threshold    REAL NOT NULL,
          value        REAL NOT NULL,
          triggered_at INTEGER NOT NULL,
          resolved_at  INTEGER
        );
        CREATE INDEX IF NOT EXISTS idx_alert_events_rule ON alert_events(rule_id, triggered_at DESC);
        CREATE INDEX IF NOT EXISTS idx_alert_events_time ON alert_events(triggered_at DESC);
        CREATE INDEX IF NOT EXISTS idx_alert_events_device ON alert_events(device_id, triggered_at DESC);
      `)
    }
  },
  {
    version: 8,
    name: 'history_aggregates_rules_notifications',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS telemetry_1m (
          device_id   TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
          metric_key  TEXT NOT NULL,
          bucket_at   INTEGER NOT NULL,
          avg_value   REAL NOT NULL,
          min_value   REAL NOT NULL,
          max_value   REAL NOT NULL,
          samples     INTEGER NOT NULL,
          PRIMARY KEY (device_id, metric_key, bucket_at)
        );
        CREATE INDEX IF NOT EXISTS idx_telemetry_1m_bucket ON telemetry_1m(bucket_at);

        CREATE TABLE IF NOT EXISTS telemetry_1h (
          device_id   TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
          metric_key  TEXT NOT NULL,
          bucket_at   INTEGER NOT NULL,
          avg_value   REAL NOT NULL,
          min_value   REAL NOT NULL,
          max_value   REAL NOT NULL,
          samples     INTEGER NOT NULL,
          PRIMARY KEY (device_id, metric_key, bucket_at)
        );
        CREATE INDEX IF NOT EXISTS idx_telemetry_1h_bucket ON telemetry_1h(bucket_at);

        ALTER TABLE alert_rules ADD COLUMN hysteresis REAL NOT NULL DEFAULT 0;
        ALTER TABLE alert_rules ADD COLUMN cooldown_seconds INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE alert_rules ADD COLUMN last_triggered_at INTEGER;

        CREATE TABLE IF NOT EXISTS rule_executions (
          id           TEXT PRIMARY KEY,
          rule_id      TEXT REFERENCES alert_rules(id) ON DELETE SET NULL,
          device_id    TEXT REFERENCES devices(id) ON DELETE SET NULL,
          kind         TEXT NOT NULL,
          status       TEXT NOT NULL,
          message      TEXT NOT NULL,
          details_json TEXT NOT NULL DEFAULT '{}',
          created_at   INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_rule_executions_time ON rule_executions(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_rule_executions_rule ON rule_executions(rule_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS notifications (
          id         TEXT PRIMARY KEY,
          source     TEXT NOT NULL,
          severity   TEXT NOT NULL,
          title      TEXT NOT NULL,
          message    TEXT NOT NULL,
          device_id  TEXT REFERENCES devices(id) ON DELETE SET NULL,
          rule_id    TEXT REFERENCES alert_rules(id) ON DELETE SET NULL,
          read_at    INTEGER,
          created_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_notifications_time ON notifications(created_at DESC);
      `)
    }
  },
  {
    version: 9,
    name: 'alert_actions',
    up: (db) => {
      db.exec(
        `ALTER TABLE alert_rules ADD COLUMN action_json TEXT NOT NULL DEFAULT '{"kind":"notify"}';`
      )
    }
  },
  {
    version: 10,
    name: 'floating_widgets',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS floating_widgets (
          id TEXT PRIMARY KEY,
          dashboard_id TEXT NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
          widget_id TEXT NOT NULL,
          x INTEGER NOT NULL,
          y INTEGER NOT NULL,
          width INTEGER NOT NULL,
          height INTEGER NOT NULL,
          opacity REAL NOT NULL DEFAULT 1,
          always_on_top INTEGER NOT NULL DEFAULT 0,
          locked INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL,
          UNIQUE(dashboard_id, widget_id)
        );
        CREATE INDEX IF NOT EXISTS idx_floating_widgets_dashboard ON floating_widgets(dashboard_id);
      `)
    }
  },
  {
    version: 11,
    name: 'scheduled_reminders',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS reminders (
          id           TEXT PRIMARY KEY,
          title        TEXT NOT NULL,
          message      TEXT NOT NULL,
          due_at       INTEGER NOT NULL,
          recurrence   TEXT NOT NULL DEFAULT 'none',
          days_json    TEXT NOT NULL DEFAULT '[0,1,2,3,4,5,6]',
          enabled      INTEGER NOT NULL DEFAULT 1,
          legacy       INTEGER NOT NULL DEFAULT 0,
          last_fired_at INTEGER,
          created_at   INTEGER NOT NULL,
          updated_at   INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders(due_at, enabled);

        CREATE TABLE IF NOT EXISTS reminder_deliveries (
          id            TEXT PRIMARY KEY,
          reminder_id   TEXT NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,
          occurrence_at INTEGER NOT NULL,
          channel       TEXT NOT NULL,
          status        TEXT NOT NULL,
          error         TEXT,
          created_at    INTEGER NOT NULL,
          UNIQUE(reminder_id, occurrence_at, channel)
        );
        CREATE INDEX IF NOT EXISTS idx_reminder_deliveries_occurrence
          ON reminder_deliveries(reminder_id, occurrence_at);
      `)
    }
  }
]
