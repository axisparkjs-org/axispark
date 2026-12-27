export interface User {
    id: string;
    name: string;
}

export interface Post {
    id: string;
    userId: string;
    title: string;
}

export const users: User[] = [
    { id: '1', name: 'Ada' },
    { id: '2', name: 'Grace' }
];

export const posts: Post[] = [
    { id: '10', userId: '1', title: 'Notes on the Analytical Engine' },
    { id: '20', userId: '2', title: 'The first compiler' },
    { id: '21', userId: '2', title: 'COBOL' }
];

/** Counts the calls to the database, so the e2e tests can check that the posts of a query are loaded in one batch. */
export const stats = { batches: 0, cancelled: false };
