import { Controller, Get } from '@axisparkjs/http';

@Controller({ host: 'admin.example.test', path: 'users' })
export class AdminUsersController {
    @Get()
    index() {
        return { surface: 'admin' };
    }
}

@Controller({ host: 'api.example.test', path: 'users' })
export class ApiUsersController {
    @Get()
    index() {
        return { surface: 'api' };
    }
}

@Controller({ host: '*.wildcard.example.test', path: 'users' })
export class WildcardUsersController {
    @Get()
    index() {
        return { surface: 'wildcard' };
    }
}

@Controller({ host: ':tenant.named.example.test', path: 'users' })
export class NamedTenantUsersController {
    @Get()
    index() {
        return { surface: 'named-tenant' };
    }
}

// Several hosts: it answers to its exact host, and to any host without a more specific controller.
@Controller({ host: ['www.example.test', '*'], path: 'home' })
export class HomeController {
    @Get()
    index() {
        return { surface: 'home' };
    }
}

@Controller({ host: 'admin.example.test', path: 'home' })
export class AdminHomeController {
    @Get()
    index() {
        return { surface: 'admin-home' };
    }
}

@Controller({ host: ':tenant.example.test', path: 'home' })
export class TenantHomeController {
    @Get()
    index() {
        return { surface: 'tenant-home' };
    }
}

@Controller('public')
export class PublicController {
    @Get()
    index() {
        return { surface: 'public' };
    }
}
