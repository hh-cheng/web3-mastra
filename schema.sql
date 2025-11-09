-- Mastra D1 Database Schema
-- This schema is used for storing Mastra observability, traces, scores, memory, and other data

-- Memory tables for agent conversations
CREATE TABLE IF NOT EXISTS memory_threads (
  id TEXT PRIMARY KEY,
  resource_id TEXT NOT NULL,
  title TEXT,
  metadata TEXT,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
);

CREATE TABLE IF NOT EXISTS memory_messages (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  metadata TEXT,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
);

-- Traces and observability tables
CREATE TABLE IF NOT EXISTS traces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  start_time INTEGER NOT NULL,
  end_time INTEGER,
  duration INTEGER,
  status TEXT,
  metadata TEXT,
  parent_id TEXT,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
);

CREATE TABLE IF NOT EXISTS spans (
  id TEXT PRIMARY KEY,
  trace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  start_time INTEGER NOT NULL,
  end_time INTEGER,
  duration INTEGER,
  status TEXT,
  metadata TEXT,
  parent_span_id TEXT,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
);

CREATE TABLE IF NOT EXISTS scores (
  id TEXT PRIMARY KEY,
  trace_id TEXT NOT NULL,
  scorer_name TEXT NOT NULL,
  score_value REAL NOT NULL,
  score_metadata TEXT,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
);

CREATE TABLE IF NOT EXISTS evaluations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  input TEXT,
  output TEXT,
  expected_output TEXT,
  score REAL,
  metadata TEXT,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_memory_threads_resource_id ON memory_threads(resource_id);
CREATE INDEX IF NOT EXISTS idx_memory_threads_created_at ON memory_threads(created_at);

CREATE INDEX IF NOT EXISTS idx_memory_messages_thread_id ON memory_messages(thread_id);
CREATE INDEX IF NOT EXISTS idx_memory_messages_created_at ON memory_messages(created_at);

CREATE INDEX IF NOT EXISTS idx_traces_name ON traces(name);
CREATE INDEX IF NOT EXISTS idx_traces_type ON traces(type);
CREATE INDEX IF NOT EXISTS idx_traces_created_at ON traces(created_at);
CREATE INDEX IF NOT EXISTS idx_traces_parent_id ON traces(parent_id);

CREATE INDEX IF NOT EXISTS idx_spans_trace_id ON spans(trace_id);
CREATE INDEX IF NOT EXISTS idx_spans_name ON spans(name);
CREATE INDEX IF NOT EXISTS idx_spans_type ON spans(type);
CREATE INDEX IF NOT EXISTS idx_spans_parent_span_id ON spans(parent_span_id);

CREATE INDEX IF NOT EXISTS idx_scores_trace_id ON scores(trace_id);
CREATE INDEX IF NOT EXISTS idx_scores_scorer_name ON scores(scorer_name);

CREATE INDEX IF NOT EXISTS idx_evaluations_name ON evaluations(name);
CREATE INDEX IF NOT EXISTS idx_evaluations_type ON evaluations(type);

