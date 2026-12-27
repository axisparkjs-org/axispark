import { Controller, Get, NotFoundError, Path } from '@axisparkjs/http';
import { users } from './users';

/** A REST endpoint served by the HTTP plugin next to the GraphQL endpoint. */
@Controller('users')
export class UserController {
    @Get(':id')
    getUser(@Path('id') id: string) {
        const user = users.find((candidate) => candidate.id === id);
        if (!user) throw new NotFoundError(`User ${id} not found`);
        return user;
    }
}
