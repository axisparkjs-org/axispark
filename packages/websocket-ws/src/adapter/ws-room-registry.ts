/**
 * The rooms of a namespace, kept in memory because `ws` has no rooms. They are not shared between the instances of an application.
 */
export class WsRoomRegistry<TMember> {
    private readonly members = new Map<string, Set<TMember>>();
    private readonly rooms = new Map<TMember, Set<string>>();

    join(room: string, member: TMember): void {
        this.add(this.members, room, member);
        this.add(this.rooms, member, room);
    }

    leave(room: string, member: TMember): void {
        this.remove(this.members, room, member);
        this.remove(this.rooms, member, room);
    }

    leaveAll(member: TMember): void {
        for (const room of this.getRooms(member)) this.leave(room, member);
    }

    getRooms(member: TMember): readonly string[] {
        return [...(this.rooms.get(member) ?? [])];
    }

    getMembers(room: string): readonly TMember[] {
        return [...(this.members.get(room) ?? [])];
    }

    private add<K, V>(map: Map<K, Set<V>>, key: K, value: V): void {
        const values = map.get(key);
        if (values) values.add(value);
        else map.set(key, new Set([value]));
    }

    private remove<K, V>(map: Map<K, Set<V>>, key: K, value: V): void {
        const values = map.get(key);
        // The empty sets are removed, so the rooms that are no longer used do not accumulate.
        if (values?.delete(value) && values.size === 0) map.delete(key);
    }
}
