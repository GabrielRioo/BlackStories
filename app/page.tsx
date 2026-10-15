"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { hasSupabase, supabaseBrowser } from "@/lib/supabase";
import {
  getGameRoom,
  listEditions,
  listEditorCards,
  listLibraryCards,
  listRoomMessages,
  postRoomMessage,
  revealLibraryCard,
  type Edition,
  type LibraryCard,
  type RoomState,
} from "@/lib/game-api";
import type { ChatMessage, NarratorMode, Player } from "@/lib/types";
import type { User } from "@supabase/supabase-js";
import {
  createP2PRoom,
  joinP2PRoom,
  resumeP2PRoom,
  type P2PSession,
} from "@/lib/p2p-game";

type View =
  | "landing"
  | "auth"
  | "dashboard"
  | "library"
  | "create"
  | "join"
  | "game"
  | "profile"
  | "admin";
const demoCard = {
  number: 17,
  title: "O último andar",
  prompt:
    "Todos os dias, ele subia até o 12º andar e fazia o restante do caminho pelas escadas. Em dias de chuva, porém, ia direto ao último andar. Por quê?",
  solution:
    "Ele era baixo e só alcançava o botão do 12º andar. Quando chovia, usava o guarda-chuva para apertar o botão do último andar.",
};
const players: Player[] = [
  { id: "you", name: "Você", initials: "VC", online: true, isHost: true },
  { id: "ana", name: "Ana Martins", initials: "AM", online: true },
  { id: "rui", name: "Rui Lima", initials: "RL", online: true },
  { id: "bia", name: "Bia Nunes", initials: "BN", online: false },
];

function Logo({
  compact = false,
  onClick,
}: {
  compact?: boolean;
  onClick?: () => void;
}) {
  return (
    <button className="wordmark" onClick={onClick}>
      <span className="wordmark-mark">?</span>
      {!compact && <span>O QUE ACONTECEU?</span>}
    </button>
  );
}

export default function Home() {
  const [view, setView] = useState<View>("dashboard");
  const [flipped, setFlipped] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [isNarrator, setIsNarrator] = useState(true);
  const [mode, setMode] = useState<NarratorMode>("rotation");
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [message, setMessage] = useState("");
  const [notes, setNotes] = useState("");
  const [toast, setToast] = useState("");
  const [mobilePanel, setMobilePanel] = useState<
    "chat" | "notes" | "players" | "room" | null
  >(null);
  const [mobileAppMenu, setMobileAppMenu] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "recovery">("login");
  const [joinCode, setJoinCode] = useState("");
  const [winner, setWinner] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [editions, setEditions] = useState<Edition[]>([]);
  const [selectedEdition, setSelectedEdition] = useState("");
  const [room, setRoom] = useState<RoomState | null>(null);
  const [roomLoading, setRoomLoading] = useState(false);
  const [p2pSession, setP2pSession] = useState<P2PSession | null>(null);
  const [restoringRoom, setRestoringRoom] = useState(true);
  const restoreStarted = useRef(false);
  const [departureNotice, setDepartureNotice] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const sb = useMemo(() => supabaseBrowser(), []);
  function applyProfileToInterface(name: string, avatar: string, birthDate = "") {
    setUser((current) => ({
      ...(current ?? { id: "local-player", is_anonymous: true }),
      user_metadata: {
        ...(current?.user_metadata ?? {}),
        display_name: name,
        avatar_icon: avatar,
        birth_date: birthDate,
      },
    }) as User);
  }
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("black-stories:player-profile") ?? "null");
      if (saved?.avatar || saved?.name) {
        applyProfileToInterface(saved.name ?? "Você", saved.avatar ?? avatarChoices[0].id, saved.birthDate ?? "");
      }
    } catch {}
  }, []);
  useEffect(() => {
    if (restoreStarted.current) return;
    restoreStarted.current = true;
    void resumeP2PRoom({
      onState: setRoom,
      onChat: setChat,
      onError: notify,
    }).then((session) => {
      if (!session) return;
      setP2pSession(session);
      setUser({
        id: session.identity.id,
        user_metadata: {
          display_name: session.identity.name,
          avatar_icon: session.identity.avatarUrl,
        },
      } as unknown as User);
      setView("game");
    }).catch((error: Error) => {
      notify(gameError(error.message));
      setView("game");
    }).finally(() => setRestoringRoom(false));
  }, []);
  useEffect(() => {
    if (view !== "create") return;
    loadAvailableEditions();
  }, [sb, user, view]);
  useEffect(() => {
    if (p2pSession || !sb || !user) {
      setIsAdmin(false);
      return;
    }
    sb.from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => setIsAdmin(data?.is_admin === true));
  }, [sb, user, p2pSession]);
  useEffect(() => {
    if (p2pSession || !sb || !room?.id) return;
    refreshChat(room.id);
    const channel = sb
      .channel(`room:${room.id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "rooms", filter: `id=eq.${room.id}` }, () => refreshRoom(room.id))
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "room_members",
          filter: `room_id=eq.${room.id}`,
        },
        () => refreshRoom(room.id),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "rounds",
          filter: `room_id=eq.${room.id}`,
        },
        () => refreshRoom(room.id),
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `room_id=eq.${room.id}`,
        },
        () => refreshChat(room.id),
      )
      .subscribe();
    return () => {
      sb.removeChannel(channel);
    };
  }, [sb, room?.id, p2pSession]);
  function notify(text: string) {
    setToast(text);
    setTimeout(() => setToast(""), 2800);
  }
  async function loadAvailableEditions() {
    try {
      const data = await listEditions(sb);
      setEditions(data);
      setSelectedEdition((current) =>
        data.some((e) => e.id === current) ? current : data[0]?.id || "",
      );
      if (!data.length) notify("Nenhuma edição publicada foi encontrada.");
    } catch (error: any) {
      notify(gameError(error.message));
    }
  }
  async function authenticate(e: FormEvent) {
    e.preventDefault();
    await performAuthentication();
  }
  async function performAuthentication() {
    if (!sb) {
      return notify("Configure o Supabase para acessar a administração.");
    }
    setAuthSubmitting(true);
    if (authMode === "recovery") {
      const { error } = await sb.auth.updateUser({ password });
      setAuthSubmitting(false);
      if (error) return notify(authErrorMessage(error.message));
      setPassword("");
      setAuthMode("login");
      setView("dashboard");
      return notify("Senha atualizada com sucesso.");
    }
    const result = await sb.auth.signInWithPassword({ email, password });
    setAuthSubmitting(false);
    if (result.error) {
      return notify(authErrorMessage(result.error.message));
    }
    const { data: profile } = await sb
      .from("profiles")
      .select("is_admin")
      .eq("id", result.data.user.id)
      .maybeSingle();
    if (profile?.is_admin !== true) {
      await sb.auth.signOut();
      const guestName = `Investigador ${Math.floor(1000 + Math.random() * 9000)}`;
      const { data } = await sb.auth.signInAnonymously({
        options: { data: { display_name: guestName, birth_date: "1900-01-01", avatar_icon: "icon:detective" } },
      });
      setUser(data.user);
      return notify("Esta conta não tem permissão de administrador.");
    }
    setPassword("");
    setIsAdmin(true);
    setView("dashboard");
  }
  async function resetPassword() {
    if (!sb) return notify("Configure o Supabase para recuperar a senha.");
    if (!email) return notify("Digite seu e-mail primeiro.");
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: location.origin,
    });
    notify(
      error
        ? authErrorMessage(error.message)
        : "Enviamos o link de recuperação para seu e-mail.",
    );
  }
  async function signOut() {
    if (sb) {
      const { error } = await sb.auth.signOut();
      if (error) return notify(authErrorMessage(error.message));
      const guestName = `Investigador ${Math.floor(1000 + Math.random() * 9000)}`;
      const { data } = await sb.auth.signInAnonymously({
        options: {
          data: {
            display_name: guestName,
            birth_date: "1900-01-01",
            avatar_icon: "icon:detective",
          },
        },
      });
      setUser(data.user);
    }
    setView("landing");
  }
  async function refreshRoom(id: string) {
    if (!sb) return;
    try {
      const nextRoom = await getGameRoom(sb, id);
      setRoom((current) => {
        if (current?.id === nextRoom.id) {
          const removed = current.members.find((member) => !nextRoom.members.some((next) => next.id === member.id));
          if (removed && current.round?.narratorId !== removed.id) {
            setDepartureNotice(`Investigador ${removed.name} foi mandado embora.`);
            setTimeout(() => setDepartureNotice(""), 4500);
          }
        }
        return nextRoom;
      });
    } catch (error: any) {
      notify(gameError(error.message));
    }
  }
  async function refreshChat(id: string) {
    if (!sb) return;
    try {
      setChat(await listRoomMessages(sb, id));
    } catch (error: any) {
      notify(gameError(error.message));
    }
  }
  async function createRoom() {
    let editionId = selectedEdition;
    if (!editionId) {
      try {
        const available = await listEditions(sb);
        editionId = available[0]?.id || "";
        setEditions(available);
        setSelectedEdition(editionId);
      } catch (error: any) {
        return notify(gameError(error.message));
      }
    }
    if (!editionId) return notify("Nenhuma edição publicada foi encontrada.");
    setRoomLoading(true);
    try {
      const session = await createP2PRoom(editionId, mode, {
        onState: setRoom,
        onChat: setChat,
        onError: notify,
      });
      setP2pSession(session);
      setUser({
        id: session.identity.id,
        user_metadata: {
          display_name: session.identity.name,
          avatar_icon: session.identity.avatarUrl,
        },
      } as unknown as User);
      setView("game");
      notify(`Sala criada · código ${session.roomId}`);
    } catch (error: any) {
      notify(gameError(error.message));
    } finally {
      setRoomLoading(false);
    }
  }
  async function joinRoom(e: FormEvent) {
    e.preventDefault();
    if (joinCode.length !== 6)
      return notify("Digite um código válido de 6 caracteres");
    setRoomLoading(true);
    try {
      const session = await joinP2PRoom(joinCode, {
        onState: setRoom,
        onChat: setChat,
        onError: notify,
      });
      setP2pSession(session);
      setUser({
        id: session.identity.id,
        user_metadata: {
          display_name: session.identity.name,
          avatar_icon: session.identity.avatarUrl,
        },
      } as unknown as User);
      setView("game");
      notify("Você entrou na sala");
    } catch (error: any) {
      notify(gameError(error.message));
    } finally {
      setRoomLoading(false);
    }
  }
  async function sendMessage(e: FormEvent) {
    e.preventDefault();
    const body = message.trim();
    if (!body || !room || !user) return;
    setMessage("");
    try {
      if (p2pSession) await p2pSession.sendChat(body);
      else if (sb) {
        await postRoomMessage(sb, room.id, user.id, body);
        await refreshChat(room.id);
      }
    } catch (error: any) {
      setMessage(body);
      notify(gameError(error.message));
    }
  }
  async function startRoom(allowSeen = false) {
    if (!room || roomLoading) return;
    setRoomLoading(true);
    try {
      if (p2pSession) {
        await p2pSession.command({ type: "start", allowSeen });
        return;
      }
      if (!sb) return;
      const { error } = await sb.rpc("start_game_room", {
        p_room_id: room.id,
        p_members: room.members.map((member) => member.id),
        p_allow_seen: allowSeen,
      });
      if (error) throw error;
      setFlipped(false);
      setWinner("");
      await refreshRoom(room.id);
    } catch (error: any) {
      notify(gameError(error.message));
      await refreshRoom(room.id);
    } finally {
      setRoomLoading(false);
    }
  }
  async function leaveRoom() {
    if (!room) return setView("dashboard");
    const leavingRoom = room;
    setRoomLoading(true);
    try {
      if (p2pSession) {
        await p2pSession.leave();
        setP2pSession(null);
        setRoom(null);
        setView("dashboard");
        return;
      }
      if (!sb) return setView("dashboard");
      const { error } = await sb.rpc("leave_game_room", { p_room_id: leavingRoom.id });
      if (error) throw error;
      setRoom(null);
      setView("dashboard");
    } catch (error: any) {
      notify(gameError(error.message));
    } finally {
      setRoomLoading(false);
    }
  }
  async function markSolutionSeen() {
    if (!room?.round) return;
    if (p2pSession) {
      const key = "black-stories:completed-cards";
      const completed = new Set<string>(JSON.parse(localStorage.getItem(key) ?? "[]"));
      completed.add(room.round.card.id);
      localStorage.setItem(key, JSON.stringify([...completed]));
      return;
    }
    if (!sb) return;
    const { error } = await sb.rpc("mark_round_solution_seen", { p_round_id: room.round.id });
    if (error) throw error;
  }
  async function resolveDepartedNarrator() {
    if (!room) return;
    if (p2pSession) {
      await p2pSession.command({ type: "resolve-narrator" });
      return;
    }
    if (!sb) return;
    const { error } = await sb.rpc("resolve_departed_narrator", { p_room_id: room.id });
    if (error) return notify(gameError(error.message));
    setFlipped(false);
    await refreshRoom(room.id);
  }
  async function finish(action: "solved" | "skip") {
    if (action === "solved" && room?.mode === "winner" && !winner)
      return notify("Selecione quem acertou o enigma");
    if (!room?.round) return notify("A rodada ainda está carregando.");
    if (p2pSession) {
      await p2pSession.command({ type: "finish", action, winnerId: winner || null });
      setRevealed(action === "solved");
      setFlipped(false);
      setWinner("");
      return;
    }
    if (!sb) return;
    sb.rpc("finish_round", {
      target_round: room.round.id,
      action,
      selected_winner: winner || null,
    }).then(({ error }) => {
      if (error) return notify(gameError(error.message));
      setRevealed(action === "solved");
      setFlipped(false);
      setWinner("");
      refreshRoom(room.id);
      notify(
        action === "solved"
          ? "Mistério solucionado por todos!"
          : "Carta concluída apenas para o narrador",
      );
    });
  }
  async function readyForNextRound() {
    if (!p2pSession || !room?.round) return;
    await p2pSession.command({ type: "ready", roundId: room.round.id });
  }
  if (restoringRoom)
    return (
      <main className="app-shell">
        <section className="game-page game-loading"><p>Reconectando à partida…</p></section>
      </main>
    );
  if (view === "landing")
    return (
      <Landing flipped={flipped} setFlipped={setFlipped} setView={setView} />
    );
  if (view === "auth")
    return (
      <Auth
        authMode={authMode}
        setAuthMode={setAuthMode}
        email={email}
        setEmail={setEmail}
        password={password}
        setPassword={setPassword}
        authenticate={authenticate}
        resetPassword={resetPassword}
        submitting={authSubmitting}
        setView={setView}
      />
    );
  return (
    <main className="app-shell">
      {toast && (
        <div className="toast" role="status">
          ✦ {toast}
        </div>
      )}
      <header className="app-nav">
        <Logo
          onClick={() => {
            setView("dashboard");
            setMobileAppMenu(false);
          }}
        />
        <nav className={mobileAppMenu ? "open" : ""}>
          <button
            onClick={() => {
              setView("dashboard");
              setMobileAppMenu(false);
            }}
            className={view === "dashboard" ? "active" : ""}
          >
            INÍCIO
          </button>
          <button
            onClick={() => {
              setView("library");
              setMobileAppMenu(false);
            }}
            className={view === "library" ? "active" : ""}
          >
            EDIÇÕES
          </button>
          <button
            onClick={() => {
              setView("profile");
              setMobileAppMenu(false);
            }}
            className={view === "profile" ? "active" : ""}
          >
            PERFIL
          </button>
          {isAdmin && (
            <button
              onClick={() => {
                setView("admin");
                setMobileAppMenu(false);
              }}
              className={view === "admin" ? "active" : ""}
            >
              ADMIN
            </button>
          )}
        </nav>
        <button
          className="mobile-menu-button"
          onClick={() => setMobileAppMenu((open) => !open)}
          aria-expanded={mobileAppMenu}
          aria-label="Abrir menu"
        >
          {mobileAppMenu ? "×" : "☰"}
        </button>
        <button
          className="avatar-button"
          onClick={() => setView("profile")}
          aria-label="Abrir perfil"
        >
          <AvatarIcon
            value={user?.user_metadata?.avatar_icon}
            fallbackName={user?.user_metadata?.display_name}
          />
        </button>
      </header>
      {view === "dashboard" && <Dashboard setView={setView} />}{" "}
      {view === "library" && <Library notify={notify} />}{" "}
      {view === "create" && (
        <CreateRoom
          mode={mode}
          setMode={setMode}
          createRoom={createRoom}
          setView={setView}
          editions={editions}
          selectedEdition={selectedEdition}
          setSelectedEdition={setSelectedEdition}
          loading={roomLoading}
        />
      )}{" "}
      {view === "join" && (
        <JoinRoom
          joinCode={joinCode}
          setJoinCode={setJoinCode}
          joinRoom={joinRoom}
          setView={setView}
          loading={roomLoading}
        />
      )}{" "}
      {view === "profile" && (
        <Profile user={user} notify={notify} signOut={signOut} setView={setView} onProfileSaved={applyProfileToInterface} />
      )}{" "}
      {view === "admin" && <Admin notify={notify} />}{" "}
      {view === "game" && (
        <Game
          {...{
            isNarrator,
            setIsNarrator,
            flipped,
            setFlipped,
            revealed,
            mode,
            winner,
            setWinner,
            chat,
            message,
            setMessage,
            sendMessage,
            notes,
            setNotes,
            finish,
            readyForNextRound,
            startRoom,
            leaveRoom,
            markSolutionSeen,
            resolveDepartedNarrator,
            departureNotice,
            roomLoading,
            mobilePanel,
            setMobilePanel,
            setView,
            room,
            user,
            notify,
          }}
        />
      )}
    </main>
  );
}

function Landing({
  flipped,
  setFlipped,
  setView,
}: {
  flipped: boolean;
  setFlipped: (v: boolean) => void;
  setView: (v: View) => void;
}) {
  return (
    <main className="min-h-screen overflow-hidden bg-ink text-paper">
      <nav className="nav-shell">
        <Logo />
        <button className="nav-login" onClick={() => setView("auth")}>
          ADMIN
        </button>
      </nav>
      <section className="hero-shell">
        <div>
          <p className="eyebrow">
            <span /> UM ENIGMA. MUITAS PERGUNTAS.
          </p>
          <h1>
            A verdade está
            <br />
            <em>entre as linhas.</em>
          </h1>
          <p className="hero-description">
            Reúna seus amigos, investigue histórias improváveis e descubra o que
            realmente aconteceu.
          </p>
          <div className="hero-actions">
            <button className="button-primary" onClick={() => setView("create")}>
              CRIAR UMA SALA <span>→</span>
            </button>
            <button className="button-link" onClick={() => setView("join")}>
              ENTRAR COM CÓDIGO
            </button>
          </div>
          <div className="live-proof">
            <div className="avatars">
              <i>AM</i>
              <i>RL</i>
              <i>JP</i>
            </div>
            <p>
              <b>UMA EXPERIÊNCIA COLETIVA</b>
              <br />
              cada pergunta muda a história
            </p>
          </div>
        </div>
        <div className="hero-stage">
          <div className="edition-label">EDIÇÃO · CASOS IMPROVÁVEIS</div>
          <MysteryCard
            flipped={flipped}
            canFlip
            onFlip={() => setFlipped(!flipped)}
          />
          <button className="flip-hint" onClick={() => setFlipped(!flipped)}>
            <span>↻</span> CLIQUE PARA VIRAR A CARTA
          </button>
          <div className="scribble">?</div>
        </div>
      </section>
    </main>
  );
}
function MysteryCard({
  flipped,
  canFlip,
  onFlip,
  card = demoCard,
}: {
  flipped: boolean;
  canFlip: boolean;
  onFlip: () => void;
  card?: {
    number: number;
    title: string;
    prompt: string;
    solution?: string | null;
    frontColor?: string;
    backColor?: string;
  };
}) {
  const readableText = (color: string) => {
    const hex = color.replace("#", "");
    const [r, g, b] = [0, 2, 4].map((index) =>
      Number.parseInt(hex.slice(index, index + 2), 16),
    );
    return (r * 299 + g * 587 + b * 114) / 1000 > 150
      ? "#1a1816"
      : "#f6eee3";
  };
  const frontColor = card.frontColor ?? "#e9e1d3";
  const backColor = card.backColor ?? "#a9362d";
  return (
    <button
      className={`mystery-card ${flipped ? "is-flipped" : ""}`}
      onClick={() => canFlip && onFlip()}
      aria-label={canFlip ? "Virar carta" : "Carta com enigma"}
    >
      <span className="card-inner">
        <span
          className="card-face card-front"
          style={{ backgroundColor: frontColor, color: readableText(frontColor) }}
        >
          <small>CASO Nº {card.number}</small>
          <span className="card-ornament">✦</span>
          <strong>{card.title}</strong>
          <p>{card.prompt}</p>
          <span className="card-footer">O QUE ACONTECEU?</span>
        </span>
        <span
          className="card-face card-back"
          style={{ backgroundColor: backColor, color: readableText(backColor) }}
        >
          <small>A RESPOSTA</small>
          <span className="card-ornament">✦</span>
          <strong>A resposta</strong>
          <p>
            {card.solution ||
              "A solução permanece com o narrador até a revelação."}
          </p>
          <span className="card-footer">MISTÉRIO RESOLVIDO</span>
        </span>
      </span>
    </button>
  );
}

function Auth(p: any) {
  const recovery = p.authMode === "recovery";
  return (
    <section className="center-page">
      <button className="back-link" onClick={() => p.setView("landing")}>
        ← VOLTAR
      </button>
      <div className="auth-card">
        <Logo />
        <p className="eyebrow">
          <span /> {recovery ? "NOVA SENHA" : "ACESSO RESTRITO"}
        </p>
        <h2>
          {recovery ? "Proteja sua conta." : "Administração."}
        </h2>
        <form onSubmit={p.authenticate}>
          {!recovery && (
            <label>
              E-mail
              <input
                required
                autoComplete="email"
                type="email"
                value={p.email}
                onChange={(e: any) => p.setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
              />
            </label>
          )}
          <label>
            {recovery ? "Nova senha" : "Senha"}
            <input
              required
              autoComplete={
                p.authMode === "login" ? "current-password" : "new-password"
              }
              minLength={6}
              type="password"
              value={p.password}
              onChange={(e: any) => p.setPassword(e.target.value)}
              placeholder="Mínimo de 6 caracteres"
            />
          </label>
          <button disabled={p.submitting} className="button-primary full">
            {p.submitting
              ? "AGUARDE…"
              : recovery
                ? "SALVAR NOVA SENHA"
                : "ENTRAR"}
          </button>
        </form>
        {p.authMode === "login" && (
          <button
            type="button"
            className="text-action"
            onClick={p.resetPassword}
          >
            Esqueci minha senha
          </button>
        )}
        {!recovery && (
          <p className="demo-note">
            Somente administradores precisam entrar. O jogo é aberto aos jogadores.
          </p>
        )}
        {!hasSupabase && (
          <p className="demo-note">
            Modo demonstração ativo — qualquer e-mail e senha permitem explorar.
          </p>
        )}
      </div>
    </section>
  );
}

function Dashboard({ setView }: { setView: (v: View) => void }) {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [items, setItems] = useState<
    Array<Edition & { completed: number; total: number }>
  >([]);
  useEffect(() => {
    listEditions(sb)
      .then(async (editions) => {
        const result = await Promise.all(
          editions.map(async (edition) => {
            const cards = await listLibraryCards(sb, edition.id);
            return {
              ...edition,
              completed: cards.filter((card) => card.completed).length,
              total: cards.length,
            };
          }),
        );
        setItems(result);
      })
      .catch(() => setItems([]));
  }, [sb]);
  return (
    <section className="content-page">
      <header className="page-heading">
        <p className="eyebrow">
          <span /> BOA NOITE, INVESTIGADOR
        </p>
        <h2>
          Qual história vamos
          <br />
          <em>desvendar hoje?</em>
        </h2>
      </header>
      <div className="action-grid">
        <button
          className="action-card primary"
          onClick={() => setView("create")}
        >
          <b>01</b>
          <span className="big-icon">＋</span>
          <h3>Criar uma sala</h3>
          <p>Escolha uma edição, defina as regras e convide seus amigos.</p>
          <i>COMEÇAR AGORA →</i>
        </button>
        <button className="action-card" onClick={() => setView("join")}>
          <b>02</b>
          <span className="big-icon">⌕</span>
          <h3>Entrar em uma sala</h3>
          <p>Use o código de seis caracteres enviado pelo anfitrião.</p>
          <i>DIGITAR CÓDIGO →</i>
        </button>
      </div>
      <div className="editions">
        <div className="editions-heading">
          <p className="section-kicker">SUAS EDIÇÕES</p>
          <h3>Histórias esperando por você</h3>
          <button
            className="button-link editions-library-link"
            onClick={() => setView("library")}
          >
            VER TODAS AS EDIÇÕES →
          </button>
        </div>
        {items.length === 0 ? (
          <p className="library-empty">Nenhuma edição publicada ainda.</p>
        ) : (
          items.map((edition, index) => (
            <Edition
              key={edition.id}
              title={edition.title}
              label={`EDIÇÃO ${String(index + 1).padStart(2, "0")}`}
              age={edition.age_rating ? `${edition.age_rating}+` : "L"}
              progress={edition.completed}
              total={edition.total}
            />
          ))
        )}
      </div>
    </section>
  );
}
function Edition({
  title,
  label,
  age,
  progress,
  total,
}: {
  title: string;
  label: string;
  age: string;
  progress: number;
  total: number;
}) {
  return (
    <article className="edition-card">
      <span>{age}</span>
      <div>
        <small>{label}</small>
        <h4>{title}</h4>
        <p>
          {progress} de {total} enigmas concluídos
        </p>
        <progress value={progress} max={total} />
      </div>
      <b>{total - progress}</b>
    </article>
  );
}
function Library({ notify }: { notify: (text: string) => void }) {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [libraryEditions, setLibraryEditions] = useState<Edition[]>([]);
  const [editionId, setEditionId] = useState("");
  const [cards, setCards] = useState<LibraryCard[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [filter, setFilter] = useState<"all" | "done" | "new">("all");
  const [solution, setSolution] = useState<string | null>(null);
  const [detailFlipped, setDetailFlipped] = useState(false);
  const [loading, setLoading] = useState(true);
  const selected = cards.find((card) => card.id === selectedId) ?? null;
  const visible = cards.filter((card) =>
    filter === "all"
      ? true
      : filter === "done"
        ? card.completed
        : !card.completed,
  );
  const completed = cards.filter((card) => card.completed).length;

  useEffect(() => {
    listEditions(sb)
      .then((items) => {
        setLibraryEditions(items);
        setEditionId(items[0]?.id ?? "");
      })
      .catch((error: any) => notify(gameError(error.message)));
  }, [sb]);
  useEffect(() => {
    if (!editionId) return;
    setLoading(true);
    setSelectedId("");
    setSolution(null);
    setDetailFlipped(false);
    listLibraryCards(sb, editionId)
      .then(setCards)
      .catch((error: any) => notify(gameError(error.message)))
      .finally(() => setLoading(false));
  }, [sb, editionId]);

  async function reveal() {
    if (!selected) return;
    try {
      const answer = await revealLibraryCard(sb, selected.id);
      setSolution(answer);
      setDetailFlipped(true);
      setCards((current) =>
        current.map((card) =>
          card.id === selected.id ? { ...card, completed: true } : card,
        ),
      );
      notify("Carta marcada como concluída");
    } catch (error: any) {
      notify(gameError(error.message));
    }
  }

  return (
    <section className="content-page library-page">
      <header className="library-heading">
        <div>
          <p className="eyebrow">
            <span /> ARQUIVO DE CASOS
          </p>
          <h2>
            Suas edições e<br />
            <em>descobertas.</em>
          </h2>
        </div>
      </header>
      <div className="library-decks" aria-label="Edições disponíveis">
        {libraryEditions.map((edition, index) => (
          <button
            key={edition.id}
            className={`deck-box ${editionId === edition.id ? "selected" : ""}`}
            onClick={() => setEditionId(edition.id)}
            aria-label={`Abrir edição ${edition.title}`}
          >
            {edition.cover_url ? (
              <img
                className="deck-shell"
                src={edition.cover_url}
                alt={`Caixa da edição ${edition.title}`}
              />
            ) : (
              <span className="deck-placeholder" aria-hidden="true" />
            )}
          </button>
        ))}
      </div>
      <div className="library-progress">
        <span>{completed} CONCLUÍDAS</span>
        <progress value={completed} max={cards.length || 1} />
        <b>{cards.length - completed} INÉDITAS</b>
      </div>
      <div className="library-layout">
        <div className="library-index">
          <div className="library-filters">
            {(
              [
                ["all", "TODAS"],
                ["new", "INÉDITAS"],
                ["done", "CONCLUÍDAS"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                className={filter === id ? "active" : ""}
                onClick={() => setFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="library-card-list">
            {loading && <p className="library-empty">Carregando cartas…</p>}
            {!loading && visible.length === 0 && (
              <p className="library-empty">Nenhuma carta neste filtro.</p>
            )}
            {visible.map((card) => (
              <button
                key={card.id}
                className={`${selectedId === card.id ? "selected" : ""} ${card.completed ? "completed" : ""}`}
                onClick={() => {
                  setSelectedId(card.id);
                  setSolution(null);
                  setDetailFlipped(false);
                }}
              >
                <span>{String(card.card_number).padStart(2, "0")}</span>
                <div>
                  <b>{card.title}</b>
                  <small>{card.completed ? "CONCLUÍDA" : "INÉDITA"}</small>
                </div>
                <i>{card.completed ? "✓" : "→"}</i>
              </button>
            ))}
          </div>
        </div>
        <article className="library-detail">
          {selected ? (
            <>
              <MysteryCard
                card={{
                  number: selected.card_number,
                  title: selected.title,
                  prompt: selected.prompt,
                  solution: solution ?? "",
                  frontColor: selected.front_color,
                  backColor: selected.back_color,
                }}
                flipped={detailFlipped}
                canFlip={Boolean(solution)}
                onFlip={() => setDetailFlipped((current) => !current)}
              />
              {!solution ? (
                <>
                  <button className="button-primary" onClick={reveal}>
                    REVELAR RESPOSTA
                  </button>
                  <span className="reveal-warning">
                    Ao revelar, esta carta será marcada como concluída.
                  </span>
                </>
              ) : (
                <span className="reveal-warning">
                  Clique na carta para alternar entre enigma e resposta.
                </span>
              )}
            </>
          ) : (
            <div className="library-placeholder">
              <span>?</span>
              <h3>Selecione uma carta</h3>
              <p>Veja o enigma e acompanhe o que você já descobriu.</p>
            </div>
          )}
        </article>
      </div>
    </section>
  );
}
function CreateRoom({
  mode,
  setMode,
  createRoom,
  setView,
  editions,
  selectedEdition,
  setSelectedEdition,
  loading,
}: any) {
  const modes: [NarratorMode, string, string][] = [
    [
      "rotation",
      "Rodízio automático",
      "Cada rodada passa para a próxima pessoa.",
    ],
    ["host", "Host escolhe", "O anfitrião define quem narra."],
    ["fixed", "Narrador fixo", "Uma pessoa conduz toda a sessão."],
    ["winner", "Quem acertou", "O vencedor narra o próximo enigma."],
  ];
  return (
    <section className="form-page">
      <button className="back-link" onClick={() => setView("dashboard")}>
        ← VOLTAR
      </button>
      <div className="form-heading">
        <p className="eyebrow">
          <span /> NOVA SALA
        </p>
        <h2>
          Prepare o <em>mistério.</em>
        </h2>
      </div>
      <div className="setup-grid">
        <div>
          <label className="field-title">01 · ESCOLHA A EDIÇÃO</label>
          {editions.length ? (
            editions.map((edition: Edition) => (
              <button
                key={edition.id}
                className={`edition-choice ${selectedEdition === edition.id ? "selected" : ""}`}
                onClick={() => setSelectedEdition(edition.id)}
              >
                <div>
                  <small>{edition.title.toUpperCase()}</small>
                  <strong>
                    {edition.category} · {edition.age_rating || "L"}+
                  </strong>
                </div>
                <span>{selectedEdition === edition.id ? "✓" : "○"}</span>
              </button>
            ))
          ) : (
            <p>Nenhuma edição publicada foi encontrada.</p>
          )}
          <label className="confirm">
            <input type="checkbox" /> Confirmo que todos atendem à classificação
            indicada.
          </label>
        </div>
        <div>
          <label className="field-title">02 · QUEM NARRA?</label>
          <div className="mode-list">
            {modes.map(([id, title, desc]) => (
              <button
                key={id}
                className={mode === id ? "selected" : ""}
                onClick={() => setMode(id)}
              >
                <i>{mode === id ? "●" : "○"}</i>
                <span>
                  <b>{title}</b>
                  <small>{desc}</small>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <button
        disabled={loading || !selectedEdition}
        className="button-primary create-button"
        onClick={createRoom}
      >
        {loading ? "CRIANDO SALA…" : "CRIAR SALA PRIVADA →"}
      </button>
    </section>
  );
}
function JoinRoom({ joinCode, setJoinCode, joinRoom, setView, loading }: any) {
  return (
    <section className="center-page">
      <button className="back-link" onClick={() => setView("dashboard")}>
        ← VOLTAR
      </button>
      <div className="auth-card code-card">
        <p className="eyebrow">
          <span /> CONVITE
        </p>
        <h2>
          Entre na <em>sala.</em>
        </h2>
        <p>Digite o código compartilhado pelo anfitrião.</p>
        <form onSubmit={joinRoom}>
          <input
            className="code-input"
            autoFocus
            maxLength={6}
            value={joinCode}
            onChange={(e: any) =>
              setJoinCode(
                e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""),
              )
            }
            placeholder="Q7M4K2"
          />
          <button disabled={loading} className="button-primary full">
            {loading ? "ENTRANDO…" : "ENTRAR NA SALA →"}
          </button>
        </form>
      </div>
    </section>
  );
}

function Game(p: any) {
  const [confirmedGroup, setConfirmedGroup] = useState("");
  const [confirmReveal, setConfirmReveal] = useState(false);
  const [revealingToEveryone, setRevealingToEveryone] = useState(false);
  const room: RoomState | null = p.room;
  const round = room?.round;
  const [graceSeconds, setGraceSeconds] = useState(30);
  useEffect(() => {
    const leftAt = room?.round?.narratorLeftAt;
    if (!leftAt) { setGraceSeconds(30); return; }
    let finished = false;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((new Date(leftAt).getTime() + 30000 - Date.now()) / 1000));
      setGraceSeconds(remaining);
      if (remaining === 0 && !finished) { finished = true; p.resolveDepartedNarrator(); }
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [room?.round?.id, room?.round?.narratorLeftAt]);
  useEffect(() => {
    if (round?.status === "revealed" && round.card.id) {
      try {
        const key = "black-stories:completed-cards";
        const completed = new Set<string>(JSON.parse(localStorage.getItem(key) ?? "[]"));
        completed.add(round.card.id);
        localStorage.setItem(key, JSON.stringify([...completed]));
      } catch {}
    }
  }, [round?.id, round?.status]);
  useEffect(() => {
    setConfirmReveal(false);
    setRevealingToEveryone(false);
  }, [round?.id]);
  if (!room)
    return (
      <section className="game-page game-loading">
        <p>Carregando a sala…</p>
      </section>
    );
  const livePlayers = room.members.map((x) => ({
    id: x.id,
    name: x.name,
    initials: initials(x.name),
    avatar: x.avatarUrl,
    online: true,
    isHost: x.isHost,
  }));
  const groupKey = JSON.stringify(room.members.map((member) => [member.id, member.joinedAt]));
  const card = round?.card;
  const isNarrator = p.user?.id === round?.narratorId;
  const readyMemberIds = round?.readyMemberIds ?? [];
  const isReadyForNextRound = Boolean(p.user?.id && readyMemberIds.includes(p.user.id));
  const roomCode = room.code;
  const inviteUrl = `${location.origin}?room=${roomCode}`;
  async function copyCode() {
    await navigator.clipboard?.writeText(roomCode);
    p.notify("Código da sala copiado");
  }
  async function shareInvite() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "O Que Aconteceu?",
          text: `Entre na minha sala com o código ${roomCode}`,
          url: inviteUrl,
        });
        return;
      } catch (error: any) {
        if (error?.name === "AbortError") return;
      }
    }
    await navigator.clipboard?.writeText(inviteUrl);
    p.notify("Link do convite copiado");
  }
  if (!round || !card) return (
    <section className="lobby-page">
      <div className="lobby-heading">
        <p className="eyebrow"><span /> SALA DE ESPERA</p>
        <h1>{room.exhausted ? <>Histórias <em>esgotadas.</em></> : <>A mesa está <em>quase pronta.</em></>}</h1>
        <p>{room.exhausted ? "Todo mundo desta sala já conhece pelo menos uma das histórias restantes." : "Convide o grupo e comece quando todos estiverem por aqui."}</p>
      </div>
      <div className="lobby-grid">
        <article className="lobby-room-card">
          <span className="lobby-card-number" aria-hidden="true">?</span>
          <p className="section-kicker">{room.edition.title}</p>
          <div className="lobby-code-block"><span>CÓDIGO DA SALA</span><strong>{roomCode}</strong></div>
          <div className="lobby-share-actions"><button className="button-primary" onClick={shareInvite}>ENVIAR CONVITE <span>↗</span></button><button className="button-link" onClick={copyCode}>COPIAR CÓDIGO</button></div>
          <small>Compartilhe o código ou envie o link para seus amigos.</small>
        </article>
        <article className="lobby-party-card">
          <header><div><p className="section-kicker">INVESTIGADORES</p><h2>Na sala</h2></div><strong>{String(room.members.length).padStart(2, "0")}</strong></header>
          <div className="lobby-member-list">{room.members.map((member) => <div className="lobby-member" key={member.id}><span className="lobby-member-avatar"><AvatarIcon value={member.avatarUrl} fallbackName={member.name} /><i /></span><div><b>{member.name}</b><small>{member.isHost ? "ANFITRIÃO" : "INVESTIGADOR"}</small></div>{member.id === p.user?.id && <em>VOCÊ</em>}</div>)}</div>
          <p className="lobby-live"><i /> A sala atualiza quando alguém entra</p>
        </article>
      </div>
      {room.exhausted && <p role="status">Não é possível iniciar outra rodada com histórias inéditas para todos nesta edição. As cartas restantes já tiveram a resposta vista por alguém do grupo ou já foram jogadas nesta sala. O anfitrião pode continuar com histórias conhecidas.</p>}
      {p.user?.id === room.hostId ? <>
        <div className="lobby-host-copy"><div><p className="section-kicker">PARA O ANFITRIÃO</p><h2>{room.exhausted ? "Como deseja continuar?" : "Todos chegaram?"}</h2></div><p>Ao começar, vamos comparar o histórico de todos e separar apenas histórias inéditas para o grupo.</p></div>
        <label className="lobby-confirm"><input type="checkbox" checked={confirmedGroup === groupKey} onChange={(event) => setConfirmedGroup(event.target.checked ? groupKey : "")} /><span><strong>Sim, todos já estão na sala</strong><small>A confirmação será desmarcada se outro participante entrar.</small></span></label>
        {room.members.length < 2 && <p className="lobby-warning">Convide pelo menos um amigo para começar.</p>}
        <div className="lobby-start-actions">
          <button className="button-primary" disabled={p.roomLoading || room.members.length < 2 || confirmedGroup !== groupKey} onClick={() => p.startRoom(false)}>{p.roomLoading ? "VERIFICANDO…" : room.exhausted ? "VERIFICAR NOVAMENTE" : "COMEÇAR PARTIDA"}<span>→</span></button>
          {room.exhausted && <button className="button-link" disabled={p.roomLoading || room.members.length < 2 || confirmedGroup !== groupKey} onClick={() => p.startRoom(true)}>COMEÇAR MESMO ASSIM</button>}
        </div>
      </> : <div className="lobby-waiting"><span className="lobby-pulse" /><div><p className="section-kicker">AGUARDANDO</p><h2>O anfitrião inicia a partida</h2><p>Assim que todos estiverem prontos, o jogo começa automaticamente para você.</p></div></div>}
      <button className="lobby-leave" onClick={p.leaveRoom} disabled={p.roomLoading}>← SAIR DA SALA</button>
    </section>
  );
  return (
    <section className="game-page">
      <header className="game-top">
        <div className="game-brand"><Logo compact /></div>
        <div className="room-share-actions">
          <b>SALA {roomCode}</b>
          <button
            className="copy-code-button"
            onClick={copyCode}
            aria-label="Copiar código da sala"
            title="Copiar código da sala"
          >
            ⧉
          </button>
          <button onClick={shareInvite}>ENVIAR CONVITE</button>
        </div>
        <div className="game-top-actions">
          <span className="connection">
            <i /> CONECTADO
          </span>
          <button
            className="leave-room-button"
            onClick={p.leaveRoom}
            disabled={p.roomLoading}
          >
            SAIR DA SALA
          </button>
        </div>
      </header>
      <aside
        className={`side-panel players-panel ${p.mobilePanel === "players" ? "open" : ""}`}
      >
        <p className="panel-title">INVESTIGADORES · {livePlayers.length}</p>
        {livePlayers.map((x: any) => (
          <div className="player" key={x.id}>
            <span>
              <AvatarIcon value={x.avatar} fallbackName={x.name} />
              <i className="online" />
            </span>
            <div>
              <b>{x.name}</b>
              <small>
                {x.isHost
                  ? "ANFITRIÃO"
                  : x.id === round?.narratorId
                    ? "NARRADOR"
                    : "INVESTIGADOR"}
              </small>
            </div>
            <span className="player-statuses">
              {round?.status === "revealed" && readyMemberIds.includes(x.id) && (
                <em className="player-ready">PRONTO ✓</em>
              )}
              {x.id === p.user?.id && <em>VOCÊ</em>}
            </span>
          </div>
        ))}
      </aside>
      <main className="game-center">
        <div className="round-meta">
          <span>
            {room?.edition.title.toUpperCase() ?? "CASOS IMPROVÁVEIS"} · Nº{" "}
            {card.number}
          </span>
          <b>
            {isNarrator ? "VOCÊ É O NARRADOR" : "OUTRO JOGADOR ESTÁ NARRANDO"}
          </b>
        </div>
        <MysteryCard
          card={card as typeof demoCard}
          flipped={round?.status === "revealed" || p.flipped}
          canFlip={isNarrator || round?.status === "revealed"}
          onFlip={async () => {
            if (isNarrator && !p.flipped) {
              try { await p.markSolutionSeen(); } catch (error: any) { return p.notify(gameError(error.message)); }
            }
            p.setFlipped(!p.flipped);
          }}
        />
        {round?.status === "revealed" ? (
          <div className="round-ready" role="status">
            <p>A resposta foi revelada para todos.</p>
            <strong>{readyMemberIds.length} DE {room.members.length} PRONTOS PARA A PRÓXIMA</strong>
            <button
              className="button-primary"
              disabled={isReadyForNextRound}
              onClick={p.readyForNextRound}
            >
              {isReadyForNextRound ? "AGUARDANDO OS DEMAIS…" : "ESTOU PRONTO →"}
            </button>
          </div>
        ) : isNarrator ? (
          <>
            <p className="narrator-tip">
              Somente você pode ver a resposta. Gire a carta quando precisar.
            </p>
            <div className="round-actions">
              <button onClick={() => p.finish("skip")}>PULAR CARTA</button>
              <button
                className="button-primary"
                onClick={() => setConfirmReveal(true)}
              >
                REVELAR E CONCLUIR
              </button>
            </div>
          </>
        ) : (
          <p className="waiting">
            Faça perguntas ao narrador e descubra o que aconteceu.
          </p>
        )}
      </main>
      <aside
        className={`side-panel social-panel ${p.mobilePanel === "chat" || p.mobilePanel === "notes" ? "open" : ""}`}
      >
        <button
          className="mobile-panel-close"
          onClick={() => p.setMobilePanel(null)}
        >
          ← VOLTAR AO JOGO
        </button>
        <div className="panel-tabs">
          <button
            className={p.mobilePanel !== "notes" ? "active" : ""}
            onClick={() => p.setMobilePanel("chat")}
          >
            CHAT
          </button>
          <button
            className={p.mobilePanel === "notes" ? "active" : ""}
            onClick={() => p.setMobilePanel("notes")}
          >
            MINHAS NOTAS
          </button>
        </div>
        {p.mobilePanel === "notes" ? (
          <textarea
            className="notes-area"
            value={p.notes}
            onChange={(e: any) => p.setNotes(e.target.value)}
            placeholder="Suas anotações são privadas…"
          />
        ) : (
          <>
            <div className="messages">
              {p.chat.length === 0 && (
                <p className="empty-chat">
                  Nenhuma mensagem ainda.
                  <br />
                  Comece a investigação.
                </p>
              )}
              {p.chat.map((m: ChatMessage) => (
                <div
                  className={`message ${m.userId === p.user?.id ? "mine" : ""}`}
                  key={m.id}
                >
                  <span>
                    <b>{m.userId === p.user?.id ? "Você" : m.name}</b>
                    <small>{m.createdAt}</small>
                  </span>
                  <p>{m.text}</p>
                </div>
              ))}
            </div>
            <form className="chat-form" onSubmit={p.sendMessage}>
              <input
                maxLength={1000}
                value={p.message}
                onChange={(e: any) => p.setMessage(e.target.value)}
                placeholder="Escreva uma pergunta…"
              />
              <button aria-label="Enviar mensagem">↑</button>
            </form>
          </>
        )}
      </aside>
      {p.mobilePanel === "room" && <aside className="mobile-room-panel"><button className="mobile-panel-close" onClick={() => p.setMobilePanel(null)}>← VOLTAR AO JOGO</button><p className="section-kicker">CÓDIGO DA SALA</p><strong>{roomCode}</strong><button className="button-primary" onClick={shareInvite}>ENVIAR CONVITE</button><button className="button-link" onClick={copyCode}>COPIAR CÓDIGO</button></aside>}
      {confirmReveal && round.status === "playing" && isNarrator && (
        <div className="dialog-backdrop" role="presentation">
          <section className="dialog-card reveal-confirmation" role="alertdialog" aria-modal="true" aria-labelledby="reveal-confirmation-title">
            <span className="dialog-symbol" aria-hidden="true">?</span>
            <p className="section-kicker">CONFIRMAR REVELAÇÃO</p>
            <h3 id="reveal-confirmation-title">Tem certeza?</h3>
            <p className="dialog-copy">
              Isso mostrará a resposta para todos os jogadores e concluirá esta rodada. Para consultar a resposta somente você, cancele e clique ou toque sobre a carta.
            </p>
            <div className="dialog-actions">
              <button
                className="button-primary"
                disabled={revealingToEveryone}
                onClick={async () => {
                  setRevealingToEveryone(true);
                  try {
                    await p.finish("solved");
                    setConfirmReveal(false);
                  } finally {
                    setRevealingToEveryone(false);
                  }
                }}
              >
                {revealingToEveryone ? "REVELANDO…" : "REVELAR PARA TODOS"}
              </button>
              <button className="dialog-secondary" disabled={revealingToEveryone} onClick={() => setConfirmReveal(false)}>
                CANCELAR
              </button>
            </div>
          </section>
        </div>
      )}
      {round.status === "paused" && round.narratorLeftAt && <div className="narrator-away-overlay" role="alert"><div className="narrator-away-card"><span className="away-mark">!</span><p className="section-kicker">PARTIDA PAUSADA</p><h2>Investigador {round.narratorName} foi mandado embora.</h2><p>O narrador tem 30 segundos para retornar e continuar de onde parou.</p><strong>{String(graceSeconds).padStart(2, "0")}</strong><small>AGUARDE</small></div></div>}
      {p.departureNotice && <div className="departure-popup" role="status"><span>!</span><p>{p.departureNotice}</p></div>}
      <nav className="mobile-game-nav">
        <button onClick={() => p.setMobilePanel(p.mobilePanel === "room" ? null : "room")}>SALA</button>
        <button
          onClick={() =>
            p.setMobilePanel(p.mobilePanel === "players" ? null : "players")
          }
        >
          PESSOAS
        </button>
        <button
          onClick={() =>
            p.setMobilePanel(p.mobilePanel === "chat" ? null : "chat")
          }
        >
          CHAT
        </button>
        <button
          onClick={() =>
            p.setMobilePanel(p.mobilePanel === "notes" ? null : "notes")
          }
        >
          NOTAS
        </button>
      </nav>
    </section>
  );
}
function Profile({
  user,
  notify,
  signOut,
  setView,
  onProfileSaved,
}: {
  user: User | null;
  notify: (s: string) => void;
  signOut: () => void;
  setView: (v: View) => void;
  onProfileSaved: (name: string, avatar: string, birthDate?: string) => void;
}) {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [name, setName] = useState(user?.user_metadata?.display_name ?? "Você");
  const [birthDate, setBirthDate] = useState(
    user?.user_metadata?.birth_date ?? "",
  );
  const [avatar, setAvatar] = useState(
    user?.user_metadata?.avatar_icon ?? avatarChoices[0].id,
  );
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (user?.is_anonymous || !user) {
      try {
        const saved = JSON.parse(localStorage.getItem("black-stories:player-profile") ?? "null");
        if (saved) {
          setName(saved.name ?? "Você");
          setBirthDate(saved.birthDate ?? "");
          setAvatar(saved.avatar ?? avatarChoices[0].id);
        }
      } catch {}
      return;
    }
    if (!sb || !user) return;
    sb.from("profiles")
      .select("display_name,birth_date,avatar_url")
      .eq("id", user.id)
      .single()
      .then(({ data }) => {
        if (data) {
          setName(data.display_name);
          setBirthDate(data.birth_date);
          setAvatar(data.avatar_url || avatarChoices[0].id);
        }
      });
  }, [sb, user]);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (user?.is_anonymous || !user || !sb) {
      const savedName = name.trim();
      localStorage.setItem(
        "black-stories:player-profile",
        JSON.stringify({ name: savedName, birthDate, avatar }),
      );
      onProfileSaved(savedName, avatar, birthDate);
      return notify("Perfil salvo neste dispositivo");
    }
    setSaving(true);
    const { error } = await sb
      .from("profiles")
      .update({
        display_name: name.trim(),
        birth_date: birthDate,
        avatar_url: avatar,
      })
      .eq("id", user.id);
    if (!error)
      await sb.auth.updateUser({
        data: {
          display_name: name.trim(),
          birth_date: birthDate,
          avatar_icon: avatar,
        },
      });
    if (!error) onProfileSaved(name.trim(), avatar, birthDate);
    setSaving(false);
    notify(error ? authErrorMessage(error.message) : "Perfil atualizado");
  }
  return (
    <section className="content-page narrow">
      <header className="page-heading">
        <p className="eyebrow">
          <span /> SEU PERFIL
        </p>
        <h2>
          A sua identidade
          <br />
          <em>na mesa.</em>
        </h2>
      </header>
      <form className="profile-form" onSubmit={save}>
        <div className="profile-avatar">
          <AvatarIcon value={avatar} fallbackName={name} />
        </div>
        <fieldset className="avatar-picker">
          <legend>Escolha seu ícone</legend>
          <div className="avatar-options">
            {avatarChoices.map((choice) => (
              <button
                key={choice.id}
                type="button"
                className={avatar === choice.id ? "selected" : ""}
                onClick={() => setAvatar(choice.id)}
                aria-label={choice.label}
                aria-pressed={avatar === choice.id}
                title={choice.label}
              >
                <span aria-hidden="true">{choice.icon}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="random-avatar-button"
            onClick={() => {
              const alternatives = avatarChoices.filter(
                (choice) => choice.id !== avatar,
              );
              setAvatar(
                alternatives[Math.floor(Math.random() * alternatives.length)].id,
              );
            }}
          >
            ↻ SORTEAR ÍCONE
          </button>
        </fieldset>
        <label>
          Nome de exibição
          <input
            required
            minLength={2}
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Data de nascimento
          <input
            required
            type="date"
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
          />
        </label>
        {!user?.is_anonymous && (
          <label>
            E-mail
            <input value={user?.email ?? ""} readOnly />
          </label>
        )}
        <label className="confirm">
          <input type="checkbox" /> Confirmo que sou maior de 18 anos para
          acessar edições adultas.
        </label>
        <button disabled={saving} className="button-primary">
          {saving ? "SALVANDO…" : "SALVAR ALTERAÇÕES"}
        </button>
        {user?.is_anonymous ? (
          <button type="button" className="text-action" onClick={() => setView("auth")}>
            Acesso de administrador
          </button>
        ) : (
          <button type="button" className="text-action" onClick={signOut}>
            Sair da administração
          </button>
        )}
      </form>
    </section>
  );
}

const avatarChoices = [
  { id: "icon:owl", icon: "🦉", label: "Coruja" },
  { id: "icon:fox", icon: "🦊", label: "Raposa" },
  { id: "icon:cat", icon: "🐈", label: "Gato" },
  { id: "icon:wolf", icon: "🐺", label: "Lobo" },
  { id: "icon:raven", icon: "🐦‍⬛", label: "Corvo" },
  { id: "icon:bat", icon: "🦇", label: "Morcego" },
  { id: "icon:detective", icon: "🕵️", label: "Detetive" },
  { id: "icon:ghost", icon: "👻", label: "Fantasma" },
  { id: "icon:alien", icon: "👽", label: "Alienígena" },
  { id: "icon:skull", icon: "💀", label: "Caveira" },
  { id: "icon:eye", icon: "👁️", label: "Olho" },
  { id: "icon:key", icon: "🗝️", label: "Chave" },
  { id: "icon:candle", icon: "🕯️", label: "Vela" },
  { id: "icon:moon", icon: "🌙", label: "Lua" },
  { id: "icon:crystal", icon: "🔮", label: "Cristal" },
  { id: "icon:footprint", icon: "👣", label: "Pegadas" },
] as const;

function AvatarIcon({
  value,
  fallbackName,
}: {
  value?: string | null;
  fallbackName?: string;
}) {
  const choice = avatarChoices.find((item) => item.id === value);
  return choice ? (
    <span className="avatar-icon" aria-hidden="true">
      {choice.icon}
    </span>
  ) : (
    <span className="avatar-initials">{initials(fallbackName)}</span>
  );
}

function initials(name?: string) {
  return (
    (name ?? "Você")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "VC"
  );
}
function authErrorMessage(message: string) {
  const normalized = message.toLowerCase();
  if (
    normalized.includes("email rate limit") ||
    normalized.includes("over_email_send_rate_limit")
  )
    return "Muitos e-mails foram solicitados em pouco tempo. Aguarde até uma hora antes de tentar novamente. Para testes frequentes, configure um servidor SMTP próprio no Supabase.";
  if (message.includes("Invalid login credentials"))
    return "E-mail ou senha incorretos.";
  if (message.includes("Email not confirmed"))
    return "Confirme seu e-mail antes de entrar.";
  if (message.includes("User already registered"))
    return "Já existe uma conta com este e-mail.";
  if (message.includes("Password should be"))
    return "A senha precisa ter pelo menos 6 caracteres.";
  return message;
}
function gameError(message: string) {
  if (message.includes("room_already_started")) return "A partida já começou. Aguarde a sala voltar à espera para entrar.";
  if (message.includes("waiting_for_players")) return "Convide pelo menos um amigo para começar.";
  if (message.includes("members_changed")) return "A lista de participantes mudou. Confira quem está na sala e tente novamente.";

  if (message.includes("room_not_found"))
    return "Sala não encontrada ou já encerrada.";
  if (message.includes("age_restricted"))
    return "Esta edição não está disponível para a sua idade.";
  if (message.includes("profile_missing"))
    return "Seu perfil ainda não existe no banco. Saia da conta, entre novamente e tente outra vez.";
  if (message.includes("edition_empty"))
    return "Esta edição ainda não possui cartas.";
  if (message.includes("JWT") || message.includes("not_authenticated"))
    return "Sua sessão expirou. Saia da conta e entre novamente.";
  if (
    message.includes("schema cache") ||
    message.includes("Could not find the function")
  )
    return `A API ainda não atualizou a função de salas. Detalhe: ${message}`;
  return `Não foi possível concluir: ${message}`;
}
function Admin({ notify }: { notify: (s: string) => void }) {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [showForm, setShowForm] = useState(false);
  const [editions, setEditions] = useState<any[]>([]);
  const [selected, setSelected] = useState<any | null>(null);
  const [cards, setCards] = useState<any[]>([]);
  const [cardForm, setCardForm] = useState(false);
  const [editingCard, setEditingCard] = useState<any | null>(null);
  const [editionForm, setEditionForm] = useState({
    title: "",
    description: "",
    category: "",
    age_rating: 0,
    card_front_color: "#e9e1d3",
    card_back_color: "#a9362d",
  });
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [replacementCover, setReplacementCover] = useState<File | null>(null);
  const [coverUploading, setCoverUploading] = useState(false);
  const [newCard, setNewCard] = useState({
    card_number: "",
    title: "",
    prompt: "",
    solution: "",
  });
  const nextCardNumber =
    cards.reduce(
      (largest, card) => Math.max(largest, Number(card.card_number) || 0),
      0,
    ) + 1;
  const editionLocked = selected?.status === "published";
  async function load() {
    if (!sb) return;
    const { data, error } = await sb
      .from("editions")
      .select("*")
      .order("created_at");
    if (error) return notify(gameError(error.message));
    const enriched = await Promise.all(
      (data ?? []).map(async (edition: any) => {
        const { count } = await sb
          .from("cards")
          .select("id", { count: "exact", head: true })
          .eq("edition_id", edition.id);
        return { ...edition, cardCount: count ?? 0 };
      }),
    );
    setEditions(enriched);
  }
  useEffect(() => {
    load();
  }, [sb]);
  async function openEdition(edition: any) {
    setSelected(edition);
    setCardForm(false);
    if (!sb) return;
    try {
      setCards(await listEditorCards(sb, edition.id));
    } catch (error: any) {
      notify(
        error.message.includes("not_allowed")
          ? "Sua conta não tem permissão de administrador."
          : gameError(error.message),
      );
    }
  }
  async function saveEdition(e: FormEvent) {
    e.preventDefault();
    if (!sb) return;
    if (!coverFile) return notify("Selecione uma capa para a edição.");
    if (!["image/png", "image/jpeg"].includes(coverFile.type))
      return notify("A capa precisa ser um arquivo PNG, JPG ou JPEG.");
    if (coverFile.size > 10 * 1024 * 1024)
      return notify("A capa deve ter no máximo 10 MB.");
    const path = `${crypto.randomUUID()}-${coverFile.name.replace(/[^a-zA-Z0-9._-]/g, "")}`;
    const upload = await sb.storage
      .from("edition-covers")
      .upload(path, coverFile, { upsert: false });
    if (upload.error) return notify(gameError(upload.error.message));
    const cover_url = sb.storage.from("edition-covers").getPublicUrl(path)
      .data.publicUrl;
    const { error } = await sb
      .from("editions")
      .insert({ ...editionForm, cover_url, status: "draft" });
    if (error) return notify(gameError(error.message));
    setShowForm(false);
    setEditionForm({
      title: "",
      description: "",
      category: "",
      age_rating: 0,
      card_front_color: "#e9e1d3",
      card_back_color: "#a9362d",
    });
    setCoverFile(null);
    await load();
    notify("Edição criada como rascunho");
  }
  async function saveCard(e: FormEvent) {
    e.preventDefault();
    if (!sb || !selected) return;
    if (editionLocked)
      return notify("Mova a edição para rascunho antes de editar cartas.");
    const cardNumber = editingCard
      ? Number(editingCard.card_number)
      : nextCardNumber;
    const payload = {
      edition_id: selected.id,
      card_number: cardNumber,
      title: newCard.title,
      prompt: newCard.prompt,
      solution: newCard.solution,
      sort_order: cardNumber,
    };
    const { error } = editingCard
      ? await sb.from("cards").update(payload).eq("id", editingCard.id)
      : await sb.from("cards").insert(payload);
    if (error) return notify(gameError(error.message));
    setNewCard({
      card_number: "",
      title: "",
      prompt: "",
      solution: "",
    });
    setCardForm(false);
    setEditingCard(null);
    await openEdition(selected);
    notify(editingCard ? "Carta atualizada" : "Carta adicionada");
  }
  async function toggleEdition() {
    if (!sb || !selected) return;
    const status = selected.status === "published" ? "draft" : "published";
    const { error } = await sb
      .from("editions")
      .update({ status })
      .eq("id", selected.id);
    if (error) return notify(gameError(error.message));
    const updated = { ...selected, status };
    if (status === "published") {
      setCardForm(false);
      setEditingCard(null);
      setReplacementCover(null);
    }
    setSelected(updated);
    setEditions((all) =>
      all.map((item) => (item.id === selected.id ? updated : item)),
    );
    notify(
      status === "published"
        ? "Edição publicada"
        : "Edição movida para rascunho",
    );
  }
  async function saveEditionColors() {
    if (!sb || !selected) return;
    if (editionLocked)
      return notify("Mova a edição para rascunho antes de alterar as cores.");
    const colors = {
      card_front_color: selected.card_front_color ?? "#e9e1d3",
      card_back_color: selected.card_back_color ?? "#a9362d",
    };
    const { error } = await sb
      .from("editions")
      .update(colors)
      .eq("id", selected.id);
    if (error) return notify(gameError(error.message));
    setEditions((all) =>
      all.map((edition) =>
        edition.id === selected.id ? { ...edition, ...colors } : edition,
      ),
    );
    notify("Cores da edição atualizadas");
  }
  async function replaceCover(e?: FormEvent) {
    e?.preventDefault();
    if (editionLocked)
      return notify("Mova a edição para rascunho antes de alterar a capa.");
    if (!sb || !selected || !replacementCover)
      return notify("Selecione um arquivo PNG, JPG ou JPEG.");
    if (!["image/png", "image/jpeg"].includes(replacementCover.type))
      return notify("A capa precisa ser um arquivo PNG, JPG ou JPEG.");
    if (replacementCover.size > 10 * 1024 * 1024)
      return notify("A capa deve ter no máximo 10 MB.");
    setCoverUploading(true);
    const extension = replacementCover.type === "image/png" ? "png" : "jpg";
    const path = `${selected.id}-${crypto.randomUUID()}.${extension}`;
    const upload = await sb.storage
      .from("edition-covers")
      .upload(path, replacementCover);
    if (upload.error) {
      setCoverUploading(false);
      return notify(`Falha no upload: ${upload.error.message}`);
    }
    const cover_url = sb.storage.from("edition-covers").getPublicUrl(path)
      .data.publicUrl;
    const { error } = await sb
      .from("editions")
      .update({ cover_url })
      .eq("id", selected.id);
    if (error) {
      setCoverUploading(false);
      return notify(`Falha ao vincular a capa: ${error.message}`);
    }
    const updated = { ...selected, cover_url };
    setSelected(updated);
    setEditions((all) =>
      all.map((item) => (item.id === selected.id ? updated : item)),
    );
    setReplacementCover(null);
    setCoverUploading(false);
    notify("Capa atualizada");
  }
  return (
    <section className="content-page">
      <header className="admin-heading">
        <div>
          <p className="eyebrow">
            <span /> PAINEL EDITORIAL
          </p>
          <h2>
            Edições e <em>cartas.</em>
          </h2>
        </div>
        <button
          className="button-primary"
          onClick={() => setShowForm(!showForm)}
        >
          ＋ NOVA EDIÇÃO
        </button>
      </header>
      {showForm && (
        <form className="inline-editor" onSubmit={saveEdition}>
          <input
            required
            placeholder="Título da edição"
            value={editionForm.title}
            onChange={(e) =>
              setEditionForm({ ...editionForm, title: e.target.value })
            }
          />
          <label className="cover-upload">
            CAPA DA EDIÇÃO
            <input
              required
              type="file"
              accept="image/png,image/jpeg"
              onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
            />
          </label>
          <input
            required
            placeholder="Descrição"
            value={editionForm.description}
            onChange={(e) =>
              setEditionForm({ ...editionForm, description: e.target.value })
            }
          />
          <input
            required
            placeholder="Categoria"
            value={editionForm.category}
            onChange={(e) =>
              setEditionForm({ ...editionForm, category: e.target.value })
            }
          />
          <select
            value={editionForm.age_rating}
            onChange={(e) =>
              setEditionForm({
                ...editionForm,
                age_rating: Number(e.target.value),
              })
            }
          >
            <option value={0}>Livre</option>
            <option value={14}>14 anos</option>
            <option value={18}>18 anos</option>
          </select>
          <div className="edition-color-field">
            <span>FRENTE DAS CARTAS</span>
            <input
              type="color"
              value={editionForm.card_front_color}
              onChange={(e) =>
                setEditionForm({
                  ...editionForm,
                  card_front_color: e.target.value,
                })
              }
            />
            <code>{editionForm.card_front_color.toUpperCase()}</code>
          </div>
          <div className="edition-color-field">
            <span>VERSO DAS CARTAS</span>
            <input
              type="color"
              value={editionForm.card_back_color}
              onChange={(e) =>
                setEditionForm({
                  ...editionForm,
                  card_back_color: e.target.value,
                })
              }
            />
            <code>{editionForm.card_back_color.toUpperCase()}</code>
          </div>
          <button className="button-primary">SALVAR RASCUNHO</button>
        </form>
      )}
      <div className="admin-table">
        <div className="table-head">
          <span>EDIÇÃO</span>
          <span>CATEGORIA</span>
          <span>CARTAS</span>
          <span>STATUS</span>
          <span />
        </div>
        {editions.map((r, i) => (
          <div className="table-row" key={r.id}>
            <span>
              <i>0{i + 1}</i>
              <b>{r.title}</b>
            </span>
            <span>{r.category}</span>
            <span>{r.cardCount ?? 0}</span>
            <span>
              <em className={r.status}>
                {r.status === "published" ? "PUBLICADA" : "RASCUNHO"}
              </em>
            </span>
            <button onClick={() => openEdition(r)}>EDITAR →</button>
          </div>
        ))}
      </div>
      {selected && (
        <section className="admin-editor-panel">
          <header>
            <div>
              <p className="section-kicker">EDIÇÃO SELECIONADA</p>
              <h3>{selected.title}</h3>
              <p>{selected.description}</p>
            </div>
            <div>
              <button
                className={`button-primary edition-status-action ${
                  selected.status === "published"
                    ? "move-to-draft"
                    : "publish-edition"
                }`}
                onClick={toggleEdition}
              >
                {selected.status === "published"
                  ? "MOVER PARA RASCUNHO"
                  : "PUBLICAR EDIÇÃO"}
              </button>
              <button className="text-action" onClick={() => setSelected(null)}>
                Fechar
              </button>
            </div>
          </header>
          {editionLocked && (
            <div className="published-lock-notice">
              EDIÇÃO PUBLICADA · Mova para rascunho para fazer alterações.
            </div>
          )}
          <div
            className={`edition-theme-editor ${editionLocked ? "is-locked" : ""}`}
          >
            <div>
              <small>TEMA DAS CARTAS</small>
              <strong>As cores serão aplicadas a todas as cartas desta edição.</strong>
            </div>
            <label>
              <span>FRENTE</span>
              <input
                type="color"
                disabled={editionLocked}
                value={selected.card_front_color ?? "#e9e1d3"}
                onChange={(e) =>
                  setSelected({
                    ...selected,
                    card_front_color: e.target.value,
                  })
                }
              />
              <code>
                {(selected.card_front_color ?? "#e9e1d3").toUpperCase()}
              </code>
            </label>
            <label>
              <span>VERSO</span>
              <input
                type="color"
                disabled={editionLocked}
                value={selected.card_back_color ?? "#a9362d"}
                onChange={(e) =>
                  setSelected({
                    ...selected,
                    card_back_color: e.target.value,
                  })
                }
              />
              <code>
                {(selected.card_back_color ?? "#a9362d").toUpperCase()}
              </code>
            </label>
            <button
              type="button"
              className="button-primary"
              onClick={saveEditionColors}
              disabled={editionLocked}
            >
              SALVAR CORES
            </button>
          </div>
          <form
            className={`admin-cover-editor ${editionLocked ? "is-locked" : ""}`}
            onSubmit={replaceCover}
          >
            <label
              className="cover-picker"
              htmlFor={editionLocked ? undefined : "replacement-cover"}
            >
              <span className="cover-picker-title">
                CAPA DA EDIÇÃO · PNG, JPG OU JPEG
              </span>
              <input
                id="replacement-cover"
                type="file"
                accept="image/png,image/jpeg"
                required
                disabled={editionLocked}
                onChange={(e) =>
                  setReplacementCover(e.target.files?.[0] ?? null)
                }
              />
              <span className="cover-picker-button">＋ SELECIONAR IMAGEM</span>
              <span className="cover-picker-name">
                {replacementCover?.name ?? "Nenhum arquivo selecionado"}
              </span>
            </label>
            <button
              type="submit"
              className="button-primary"
              disabled={coverUploading || editionLocked}
            >
              {coverUploading ? "ENVIANDO…" : "ATUALIZAR CAPA →"}
            </button>
          </form>
          <div className="admin-cards-toolbar">
            <b>{cards.length} CARTAS</b>
            <button
              className="button-link"
              disabled={editionLocked}
              onClick={() => {
                const opening = !cardForm || Boolean(editingCard);
                setEditingCard(null);
                setNewCard({
                  card_number: "",
                  title: "",
                  prompt: "",
                  solution: "",
                });
                setCardForm(opening);
              }}
            >
              ＋ NOVA CARTA
            </button>
          </div>
          {cardForm && (
            <form className="card-editor-form" onSubmit={saveCard}>
              <div className="automatic-card-number">
                <small>NÚMERO DA CARTA</small>
                <b>#{editingCard?.card_number ?? nextCardNumber}</b>
                <span>
                  {editingCard
                    ? "Mantido nesta edição"
                    : "Gerado automaticamente"}
                </span>
              </div>
              <input
                required
                placeholder="Título"
                value={newCard.title}
                onChange={(e) =>
                  setNewCard({ ...newCard, title: e.target.value })
                }
              />
              <textarea
                required
                placeholder="Enigma"
                value={newCard.prompt}
                onChange={(e) =>
                  setNewCard({ ...newCard, prompt: e.target.value })
                }
              />
              <textarea
                required
                placeholder="Solução"
                value={newCard.solution}
                onChange={(e) =>
                  setNewCard({ ...newCard, solution: e.target.value })
                }
              />
              <button className="button-primary">
                {editingCard ? "ATUALIZAR CARTA" : "SALVAR CARTA"}
              </button>
              {editingCard && (
                <button
                  type="button"
                  className="text-action"
                  onClick={() => {
                    setCardForm(false);
                    setEditingCard(null);
                  }}
                >
                  Cancelar
                </button>
              )}
            </form>
          )}
          <div className="admin-card-list">
            {cards.map((card) => (
              <article key={card.id}>
                <span>#{card.card_number}</span>
                <b>{card.title}</b>
                <small>{card.active ? "ATIVA" : "ARQUIVADA"}</small>
                <p>{card.prompt}</p>
                <button
                  className="button-link"
                  disabled={editionLocked}
                  onClick={() => {
                    setEditingCard(card);
                    setNewCard({
                      card_number: String(card.card_number),
                      title: card.title,
                      prompt: card.prompt,
                      solution: card.solution,
                    });
                    setCardForm(true);
                  }}
                >
                  EDITAR CARTA →
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
