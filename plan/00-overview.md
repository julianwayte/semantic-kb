# Semantic KB — Project Overview

## Product Vision
A SaaS platform that ingests, stores, and semantically indexes technical documentation for software companies. End users can ask natural-language questions and receive AI-structured answers drawn from the company's own knowledge base.

## Core Value Proposition
- Software companies connect their KB articles, product docs, SDKs, API specs, and best practices in one place
- Data is vectorized on ingestion for semantic search (not just keyword search)
- An MCP (Model Context Protocol) server exposes the knowledge to AI agents
- A public API allows SaaS products to embed semantic Q&A directly into their own UIs
- End users get answers synthesized from multiple sources, structured to solve complex issues

## Target Customer
Software companies (B2B SaaS, dev tools, platforms) that need to:
- Reduce support ticket volume through self-service AI answers
- Embed intelligent documentation search inside their own product
- Keep their AI answers grounded in their own verified content

## Delivery Phases
1. Phase 1 — Core platform: ingestion, storage, vectorization, semantic search API
2. Phase 2 — Web UI: admin portal for ingestion + search playground
3. Phase 3 — MCP server exposing knowledge to AI agents
4. Phase 4 — Multi-tenant SaaS: per-company isolation, billing, API keys
5. Phase 5 — Advanced AI: multi-source answer synthesis, answer ranking, citations
