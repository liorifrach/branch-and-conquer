# 001: Independent simulation and a compact starting ruleset

## Context

Many contributors will change the same game concurrently. Gameplay needs to be testable without rendering, and shared behavior needs reproducible checks as systems evolve.

## Decision

Keep authoritative simulation state and commands independent of Phaser. Run fixed ticks, use stable entity identifiers and integer positions, and keep state serializable. Rendering and opponent decisions consume the engine through explicit boundaries.

The initial ruleset uses headquarters, harvesters, and one combat unit. Headquarters combines resource delivery, production, and the victory objective. A fixed small map and uniform-cost navigation support a complete skirmish without requiring a construction or technology system.

## Consequences

The whole match can run in headless scenarios. New mechanics must integrate with commands, state transitions, and outcomes rather than rely on visual effects alone.

The current responsibilities are implementation choices, not permanent limits. Specialized buildings, new unit roles, richer navigation, and other mechanics may require splitting or replacing these systems. Propose such changes through a reviewed PR, update affected consumers, and record significant architectural decisions.
