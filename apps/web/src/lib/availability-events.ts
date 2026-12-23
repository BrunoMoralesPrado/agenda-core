import {
  availabilityEventSchema,
  type AvailabilityEvent
} from "@agenda-core/api";

export type AvailabilityEventListener = (event: AvailabilityEvent) => void;

type AvailabilityListenerRegistry = Map<string, Set<AvailabilityEventListener>>;

const globalForAvailabilityEvents = globalThis as typeof globalThis & {
  __agendaCoreAvailabilityListeners?: AvailabilityListenerRegistry;
};

function getListenerRegistry(): AvailabilityListenerRegistry {
  if (!globalForAvailabilityEvents.__agendaCoreAvailabilityListeners) {
    globalForAvailabilityEvents.__agendaCoreAvailabilityListeners = new Map();
  }

  return globalForAvailabilityEvents.__agendaCoreAvailabilityListeners;
}

export function publishAvailabilityEvent(event: AvailabilityEvent): void {
  const validatedEvent = availabilityEventSchema.parse(event);
  const listeners = getListenerRegistry().get(validatedEvent.tenantSlug);
  if (!listeners || listeners.size === 0) {
    return;
  }

  for (const listener of [...listeners]) {
    try {
      listener(validatedEvent);
    } catch {
      // Isolate individual subscriber failures so remaining SSE streams stay active.
    }
  }
}

export function subscribeAvailabilityEvents(
  tenantSlug: string,
  listener: AvailabilityEventListener
): () => void {
  const normalizedSlug = tenantSlug.trim();
  if (normalizedSlug.length === 0) {
    return () => {};
  }

  const registry = getListenerRegistry();
  let subscribers = registry.get(normalizedSlug);
  if (!subscribers) {
    subscribers = new Set();
    registry.set(normalizedSlug, subscribers);
  }

  const subscriberEntry: AvailabilityEventListener = (event) => {
    listener(event);
  };
  subscribers.add(subscriberEntry);

  let active = true;
  return () => {
    if (!active) {
      return;
    }
    active = false;

    const currentSubscribers = registry.get(normalizedSlug);
    if (!currentSubscribers) {
      return;
    }

    currentSubscribers.delete(subscriberEntry);
    if (currentSubscribers.size === 0) {
      registry.delete(normalizedSlug);
    }
  };
}

export function getSubscriberCount(tenantSlug: string): number {
  const normalizedSlug = tenantSlug.trim();
  if (normalizedSlug.length === 0) {
    return 0;
  }

  return getListenerRegistry().get(normalizedSlug)?.size ?? 0;
}
