import { Injectable } from '@axisparkjs/di';
import { IsString, Length } from 'class-validator';

export class GetUserRequest {
    @IsString()
    @Length(1, 10)
    id: string;
}

export interface User {
    id: string;
    name: string;
    tenant?: string;
}

@Injectable()
export class UserService {
    private readonly users: User[] = [
        { id: '1', name: 'Ada Lovelace' },
        { id: '2', name: 'Alan Turing' },
        { id: '3', name: 'Grace Hopper' }
    ];
    /** Whether the last streaming call was cancelled by its client. */
    public lastStreamCancelled = false;

    find(id: string): User | undefined {
        return this.users.find((user) => user.id === id);
    }

    async *stream(limit: number, delayMs: number, signal: AbortSignal): AsyncGenerator<User> {
        this.lastStreamCancelled = false;
        signal.addEventListener('abort', () => (this.lastStreamCancelled = true), { once: true });
        for (let index = 0; index < limit && !signal.aborted; index++) {
            if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
            yield this.users[index % this.users.length];
        }
    }
}
