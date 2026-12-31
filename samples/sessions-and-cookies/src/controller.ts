import { Body, Controller, Delete, Get, HttpRequest, HttpResponse, HttpSession, Path, Post, Request, Response, Session } from '@axisparkjs/http';

@Controller('sessions')
export class SessionController {
    constructor() {}

    @Get()
    getSessionId(@Session() session: HttpSession) {
        return session.id;
    }

    @Get('data')
    getSessionData(@Session() session: HttpSession) {
        return session.data['data'] || undefined;
    }

    @Post('data')
    setSessionData(@Session() session: HttpSession, @Body() data: any) {
        session.set('data', data);
        return session.data['data'];
    }

    // A new session after the login prevents session fixation: the id known before the login is not valid anymore.
    @Post('login')
    async login(@Session() session: HttpSession, @Body() body: { user: string }) {
        await session.regenerate();
        session.set('user', body.user);
        await session.save();
        return { id: session.id };
    }

    @Get('me')
    me(@Session() session: HttpSession) {
        return { id: session.id, user: session.get('user') ?? null };
    }

    // Reads the session again from the store, so the changes that are not saved are lost.
    @Post('reload')
    async reload(@Session() session: HttpSession) {
        session.set('user', 'not saved');
        await session.reload();
        return { id: session.id, user: session.get('user') ?? null };
    }

    @Delete('data')
    deleteSessionData(@Session() session: HttpSession) {
        session.delete('data');
    }
}

@Controller('cookies')
export class CookieController {
    constructor() {}

    @Get()
    getCookies(@Request() request: HttpRequest) {
        return request.cookies;
    }

    @Post()
    setCookie(@Response() response: HttpResponse, @Body() body: any) {
        const { name, value, options } = body;
        response.cookie(name, value, options);
    }

    @Delete(':name')
    deleteCookie(@Response() response: HttpResponse, @Path('name') name: string) {
        response.clearCookie(name);
    }
}
