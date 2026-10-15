import type { ChatMessage, NarratorMode } from "./types";
import type { RoomState } from "./game-api";
import catalog from "./catalog-data.json";

type Identity = {
  id: string;
  token: string;
  name: string;
  avatarUrl: string | null;
  completedCardIds: string[];
};

type FullCard = (typeof catalog)[number]["cards"][number];
type Member = RoomState["members"][number] & { token: string; completedCardIds: string[] };
type FullState = Omit<RoomState, "members" | "round"> & {
  version: number;
  members: Member[];
  playedCardIds: string[];
  round: null | (Omit<NonNullable<RoomState["round"]>, "card"> & { card: FullCard });
};

type Command = {
  id: string;
  expectedVersion: number;
  type: "start" | "finish" | "ready" | "resolve-narrator";
  allowSeen?: boolean;
  action?: "solved" | "skip";
  winnerId?: string | null;
  roundId?: string;
};

export type P2PSession = {
  identity: Identity;
  roomId: string;
  isHost: boolean;
  command: (command: Omit<Command, "id" | "expectedVersion">) => Promise<void>;
  sendChat: (text: string) => Promise<void>;
  leave: () => Promise<void>;
};

type Callbacks = {
  onState: (state: RoomState) => void;
  onChat: (messages: ChatMessage[]) => void;
  onError: (message: string) => void;
};

const appId = "com.gabriel.o-que-aconteceu.v1";
const activeRoomKey = "black-stories:active-p2p-room";
const hostRoomKey = (code: string) => `black-stories:host-p2p-room:${code}`;

type ActiveRoom = {
  roomId: string;
  isHost: boolean;
  editionId: string;
  mode: NarratorMode;
};

type HostSnapshot = { state: FullState; chats: ChatMessage[] };

function rememberActiveRoom(room: ActiveRoom) {
  localStorage.setItem(activeRoomKey, JSON.stringify(room));
}

function forgetActiveRoom(code: string, isHost: boolean) {
  localStorage.removeItem(activeRoomKey);
  if (isHost) localStorage.removeItem(hostRoomKey(code));
}

export function getLocalIdentity(): Identity {
  const identityKey = "black-stories:player-identity";
  const profileKey = "black-stories:player-profile";
  let stored: Partial<Identity> = {};
  let profile: { name?: string; avatar?: string } = {};
  try {
    stored = JSON.parse(localStorage.getItem(identityKey) ?? "{}");
    profile = JSON.parse(localStorage.getItem(profileKey) ?? "{}");
  } catch {}
  const identity: Identity = {
    id: stored.id || crypto.randomUUID(),
    token: stored.token || crypto.randomUUID(),
    name: profile.name || stored.name || `Investigador ${Math.floor(1000 + Math.random() * 9000)}`,
    avatarUrl: profile.avatar || stored.avatarUrl || "icon:detective",
    completedCardIds: completedCards(),
  };
  localStorage.setItem(identityKey, JSON.stringify(identity));
  return identity;
}

function completedCards() {
  try {
    return JSON.parse(localStorage.getItem("black-stories:completed-cards") ?? "[]") as string[];
  } catch {
    return [];
  }
}

export function generateRoomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
}

function publicState(state: FullState, recipientId: string): RoomState {
  return {
    ...state,
    members: state.members.map(({ token: _token, completedCardIds: _completed, ...member }) => member),
    round: state.round
      ? {
          ...state.round,
          card: {
            ...state.round.card,
            number: state.round.card.card_number,
            solution:
              state.round.narratorId === recipientId || state.round.status === "revealed"
                ? state.round.card.solution
                : null,
            frontColor: state.round.card.front_color,
            backColor: state.round.card.back_color,
          },
        }
      : null,
  };
}

function chooseCard(state: FullState, allowSeen: boolean) {
  const edition = catalog.find((item) => item.id === state.edition.id);
  if (!edition) return null;
  const seen = new Set(state.members.flatMap((member) => member.completedCardIds));
  const available = edition.cards.filter(
    (card) => !state.playedCardIds.includes(card.id) && (allowSeen || !seen.has(card.id)),
  );
  return available[Math.floor(Math.random() * available.length)] ?? null;
}

function nextNarrator(state: FullState, winnerId?: string | null) {
  const current = state.round?.narratorId;
  if (state.mode === "host" || state.mode === "fixed") return state.hostId;
  if (state.mode === "winner" && winnerId) return winnerId;
  const index = Math.max(0, state.members.findIndex((member) => member.id === current));
  return state.members[(index + 1) % state.members.length]?.id ?? state.hostId;
}

function advanceRound(state: FullState, winnerId?: string | null): FullState {
  const narratorId = nextNarrator(state, winnerId);
  const card = chooseCard(state, state.allowSeen);
  if (!card) {
    return { ...state, status: "lobby", exhausted: true, round: null, version: state.version + 1 };
  }
  return {
    ...state,
    playedCardIds: [...state.playedCardIds, card.id],
    version: state.version + 1,
    round: {
      id: crypto.randomUUID(),
      status: "playing",
      narratorId,
      narratorName: state.members.find((member) => member.id === narratorId)?.name ?? "Investigador",
      narratorLeftAt: null,
      readyMemberIds: [],
      winnerId: null,
      card,
    },
  };
}

function allActiveMembersReady(state: FullState) {
  if (!state.round || state.members.length === 0) return false;
  const ready = new Set(state.round.readyMemberIds);
  return state.members.every((member) => ready.has(member.id));
}

export async function createP2PRoom(
  editionId: string,
  mode: NarratorMode,
  callbacks: Callbacks,
  resume?: { code: string; snapshot: HostSnapshot },
): Promise<P2PSession> {
  const identity = getLocalIdentity();
  const code = resume?.code ?? generateRoomCode();
  const edition = catalog.find((item) => item.id === editionId);
  if (!edition) throw new Error("Edição indisponível.");
  const { joinRoom } = await import("trystero");
  const transport = joinRoom({ appId }, code);
  const hello = transport.makeAction("hello");
  const stateAction = transport.makeAction("state");
  const commandAction = transport.makeAction("command");
  const chatAction = transport.makeAction("chat");
  const peerMembers = new Map<string, string>();
  const processed = new Set<string>();
  let chats: ChatMessage[] = resume?.snapshot.chats ?? [];
  let state: FullState = resume?.snapshot.state ?? {
    id: crypto.randomUUID(),
    code,
    mode,
    hostId: identity.id,
    status: "lobby",
    exhausted: false,
    allowSeen: false,
    edition: { id: edition.id, title: edition.title, ageRating: edition.age_rating },
    members: [{ id: identity.id, token: identity.token, name: identity.name, avatarUrl: identity.avatarUrl, joinedAt: new Date().toISOString(), isHost: true, completedCardIds: identity.completedCardIds }],
    playedCardIds: [],
    round: null,
    version: 1,
  };

  rememberActiveRoom({ roomId: code, isHost: true, editionId, mode });
  const persistHost = () => localStorage.setItem(hostRoomKey(code), JSON.stringify({ state, chats } satisfies HostSnapshot));
  persistHost();
  callbacks.onChat(chats);

  const emit = () => callbacks.onState(publicState(state, identity.id));
  const sendStates = async () => {
    persistHost();
    emit();
    for (const [peerId, memberId] of peerMembers) {
      await stateAction.send(publicState(state, memberId), { target: peerId });
    }
  };
  const apply = async (command: Command, actorId: string) => {
    if (processed.has(command.id)) return;
    processed.add(command.id);
    if (processed.size > 300) processed.delete(processed.values().next().value!);
    // "ready" is an idempotent, commutative acknowledgement. Accepting it on a
    // slightly stale version prevents two simultaneous confirmations from
    // forcing one participant to click twice.
    if (command.type !== "ready" && command.expectedVersion !== state.version) return sendStates();
    if (command.type === "start") {
      if (actorId !== state.hostId || state.status !== "lobby" || state.members.length < 2) return;
      const card = chooseCard(state, Boolean(command.allowSeen));
      if (!card) {
        state = { ...state, exhausted: true, version: state.version + 1 };
        return sendStates();
      }
      state = { ...state, status: "playing", exhausted: false, allowSeen: Boolean(command.allowSeen), playedCardIds: [...state.playedCardIds, card.id], version: state.version + 1, round: { id: crypto.randomUUID(), status: "playing", narratorId: state.hostId, narratorName: state.members.find((m) => m.id === state.hostId)?.name ?? "Anfitrião", narratorLeftAt: null, readyMemberIds: [], winnerId: null, card } };
    } else if (command.type === "finish") {
      if (!state.round || actorId !== state.round.narratorId || state.status !== "playing") return;
      if (command.action === "solved") {
        state = { ...state, version: state.version + 1, round: { ...state.round, status: "revealed", readyMemberIds: [], winnerId: command.winnerId ?? null } };
      } else {
        state = advanceRound(state, command.winnerId);
      }
    } else if (command.type === "ready") {
      if (!state.round || command.roundId !== state.round.id || state.round.status !== "revealed" || !state.members.some((member) => member.id === actorId)) return;
      if (!state.round.readyMemberIds.includes(actorId)) {
        state = { ...state, version: state.version + 1, round: { ...state.round, readyMemberIds: [...state.round.readyMemberIds, actorId] } };
      }
      if (allActiveMembersReady(state)) state = advanceRound(state, state.round?.winnerId);
    } else if (command.type === "resolve-narrator" && state.round?.status === "paused") {
      const narratorId = nextNarrator(state);
      state = { ...state, version: state.version + 1, round: { ...state.round, status: "playing", narratorId, narratorName: state.members.find((m) => m.id === narratorId)?.name ?? "Investigador", narratorLeftAt: null } };
    }
    await sendStates();
  };

  hello.onMessage = async (incoming, { peerId }) => {
    const candidate = incoming as unknown as Partial<Identity>;
    if (
      typeof candidate.id !== "string" || candidate.id.length > 80 ||
      typeof candidate.token !== "string" || candidate.token.length > 80
    ) return;
    const member: Identity = {
      id: candidate.id,
      token: candidate.token,
      name: typeof candidate.name === "string" ? candidate.name.trim().slice(0, 40) || "Investigador" : "Investigador",
      avatarUrl: typeof candidate.avatarUrl === "string" ? candidate.avatarUrl.slice(0, 100) : null,
      completedCardIds: Array.isArray(candidate.completedCardIds)
        ? candidate.completedCardIds.filter((id): id is string => typeof id === "string").slice(0, 1000)
        : [],
    };
    const existing = state.members.find((item) => item.id === member.id);
    if (existing && existing.token !== member.token) return;
    if (existing?.id === state.hostId) return;
    peerMembers.set(peerId, member.id);
    if (existing) Object.assign(existing, { ...member, joinedAt: new Date().toISOString(), isHost: false });
    else state.members.push({ ...member, joinedAt: new Date().toISOString(), isHost: false });
    if (state.round?.narratorId === member.id && state.round.status === "paused") {
      state.round = { ...state.round, status: "playing", narratorLeftAt: null };
    }
    state.version += 1;
    await sendStates();
    await chatAction.send(JSON.parse(JSON.stringify(chats)), { target: peerId });
  };
  commandAction.onMessage = (incoming, { peerId }) => {
    const actorId = peerMembers.get(peerId);
    if (actorId) void apply(incoming as Command, actorId);
  };
  chatAction.onMessage = async (incoming, { peerId }) => {
    const actorId = peerMembers.get(peerId);
    const member = state.members.find((item) => item.id === actorId);
    if (!member || typeof incoming !== "string") return;
    chats = [...chats, { id: crypto.randomUUID(), userId: member.id, name: member.name, text: incoming.slice(0, 1000), createdAt: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) }].slice(-100);
    persistHost();
    callbacks.onChat(chats);
    await chatAction.send(JSON.parse(JSON.stringify(chats)));
  };
  transport.onPeerLeave = (peerId) => {
    const memberId = peerMembers.get(peerId);
    peerMembers.delete(peerId);
    if (!memberId) return;
    state.members = state.members.filter((member) => member.id !== memberId);
    if (state.round?.narratorId === memberId && state.round.status === "playing") state.round = { ...state.round, status: "paused", narratorLeftAt: new Date().toISOString() };
    state.version += 1;
    if (state.round?.status === "revealed" && allActiveMembersReady(state)) {
      state = advanceRound(state, state.round.winnerId);
    }
    void sendStates();
  };
  emit();
  return {
    identity,
    roomId: code,
    isHost: true,
    command: (command) => apply({ ...command, id: crypto.randomUUID(), expectedVersion: state.version }, identity.id),
    sendChat: async (text) => {
      chats = [...chats, { id: crypto.randomUUID(), userId: identity.id, name: identity.name, text: text.slice(0, 1000), createdAt: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) }].slice(-100);
      persistHost();
      callbacks.onChat(chats);
      await chatAction.send(JSON.parse(JSON.stringify(chats)));
    },
    leave: async () => {
      forgetActiveRoom(code, true);
      await transport.leave();
    },
  };
}

export async function joinP2PRoom(code: string, callbacks: Callbacks): Promise<P2PSession> {
  const identity = getLocalIdentity();
  const { joinRoom } = await import("trystero");
  const transport = joinRoom({ appId }, code);
  const hello = transport.makeAction("hello");
  const stateAction = transport.makeAction("state");
  const commandAction = transport.makeAction("command");
  const chatAction = transport.makeAction("chat");
  let hostPeerId = "";
  let currentVersion = 0;
  const connected = new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Sala não encontrada ou anfitrião indisponível.")), 15000);
    stateAction.onMessage = (incoming, { peerId }) => {
      hostPeerId = peerId;
      const nextState = incoming as unknown as RoomState & { version?: number };
      currentVersion = nextState.version ?? currentVersion;
      callbacks.onState(nextState);
      clearTimeout(timeout);
      resolve();
    };
  });
  chatAction.onMessage = (incoming) => {
    if (Array.isArray(incoming)) callbacks.onChat(incoming as unknown as ChatMessage[]);
  };
  transport.onPeerJoin = (peerId) => void hello.send(identity, { target: peerId });
  transport.onPeerLeave = (peerId) => {
    if (peerId === hostPeerId) callbacks.onError("O anfitrião encerrou ou perdeu a conexão.");
  };
  try {
    await connected;
  } catch (error) {
    await transport.leave();
    throw error;
  }
  rememberActiveRoom({ roomId: code, isHost: false, editionId: "", mode: "rotation" });
  return {
    identity,
    roomId: code,
    isHost: false,
    command: async (command) => commandAction.send({ ...command, id: crypto.randomUUID(), expectedVersion: currentVersion }, { target: hostPeerId }),
    sendChat: async (text) => chatAction.send(text, { target: hostPeerId }),
    leave: async () => {
      forgetActiveRoom(code, false);
      await transport.leave();
    },
  };
}

export async function resumeP2PRoom(callbacks: Callbacks): Promise<P2PSession | null> {
  let active: ActiveRoom | null = null;
  try {
    active = JSON.parse(localStorage.getItem(activeRoomKey) ?? "null") as ActiveRoom | null;
  } catch {}
  if (!active?.roomId) return null;
  if (!active.isHost) return joinP2PRoom(active.roomId, callbacks);

  let snapshot: HostSnapshot | null = null;
  try {
    snapshot = JSON.parse(localStorage.getItem(hostRoomKey(active.roomId)) ?? "null") as HostSnapshot | null;
  } catch {}
  if (!snapshot?.state || snapshot.state.hostId !== getLocalIdentity().id) return null;
  return createP2PRoom(active.editionId, active.mode, callbacks, { code: active.roomId, snapshot });
}
