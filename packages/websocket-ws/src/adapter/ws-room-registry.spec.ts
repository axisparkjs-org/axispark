import { WsRoomRegistry } from './ws-room-registry';

describe('WsRoomRegistry', () => {
    it('keeps the members of the rooms', () => {
        const registry = new WsRoomRegistry<string>();
        registry.join('one', 'ada');
        registry.join('one', 'bob');
        registry.join('one', 'bob');
        registry.join('two', 'ada');

        expect(registry.getMembers('one')).toEqual(['ada', 'bob']);
        expect(registry.getRooms('ada')).toEqual(['one', 'two']);

        registry.leave('one', 'ada');
        registry.leave('unknown', 'ada');

        expect(registry.getMembers('one')).toEqual(['bob']);
        expect(registry.getRooms('ada')).toEqual(['two']);
    });

    it('removes the empty rooms and members', () => {
        const registry = new WsRoomRegistry<string>();
        registry.join('one', 'ada');
        registry.join('two', 'ada');

        registry.leaveAll('ada');

        expect(registry.getMembers('one')).toEqual([]);
        expect(registry.getRooms('ada')).toEqual([]);
        expect((registry as any).members.size).toBe(0);
        expect((registry as any).rooms.size).toBe(0);
    });
});
