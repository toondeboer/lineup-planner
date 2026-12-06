import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ROLES, type Player, type Rating } from '../../core';
import { useStore } from '../../state/store';
import { Button, Card, Chip, Grow, Heading, Muted, Row, Screen, Text, TextField } from '../../ui/components';
import { useStrings } from '../../i18n';

export default function PlayerScreen() {
  const s = useStrings();
  const t = s.player;
  const { id, guest: newGuest } = useLocalSearchParams<{ id: string; guest?: string }>();
  const existing = useStore((s) => s.squad.find((p) => p.id === id));
  const upsert = useStore((s) => s.upsertPlayer);
  const remove = useStore((s) => s.removePlayer);
  const [name, setName] = useState(existing?.name ?? '');
  const [ratings, setRatings] = useState<Player['ratings']>(existing?.ratings ?? {});
  const [guest, setGuest] = useState(existing ? !!existing.isGuest : newGuest === '1');

  const save = () => {
    // keep flags such as isDemo
    const { isGuest: _old, ...rest } = existing ?? {};
    upsert({ ...rest, id, name: name.trim(), ratings, ...(guest ? { isGuest: true } : {}) });
    router.back();
  };

  return (
    <Screen>
      <Card>
        <Heading>{t.name}</Heading>
        <TextField label={guest ? t.guestName : t.playerName} value={name} onChangeText={setName} autoFocus={!existing} />
        <Row>
          <Chip label={t.guest} selected={guest} onPress={() => setGuest(!guest)} />
        </Row>
        <Muted>
          {guest ? t.guestOn : t.guestOff}
        </Muted>
      </Card>
      <Card>
        <Heading>{t.positions}</Heading>
        <Muted>{t.ratingHint}</Muted>
        {ROLES.map((role) => (
          <Row key={role} justify="space-between">
            <Grow>
              <Text>{s.roles[role]}</Text>
            </Grow>
            <Row gap="xs">
              {([0, 1, 2, 3] as Rating[]).map((value) => (
                <Chip
                  key={value}
                  label={value === 0 ? s.ratings[0] : String(value)}
                  selected={(ratings[role] ?? 0) === value}
                  onPress={() => setRatings({ ...ratings, [role]: value })}
                />
              ))}
            </Row>
          </Row>
        ))}
        <Muted>{`0 = ${s.ratings[0]}, 1 = ${s.ratings[1]}, 2 = ${s.ratings[2]}, 3 = ${s.ratings[3]}`}</Muted>
      </Card>
      <Button label={s.common.save} onPress={save} disabled={name.trim().length === 0} />
      {existing && (
        <Button
          label={guest ? t.removeGuest : t.removePlayer}
          kind="danger"
          onPress={() => {
            remove(id);
            router.back();
          }}
        />
      )}
    </Screen>
  );
}
