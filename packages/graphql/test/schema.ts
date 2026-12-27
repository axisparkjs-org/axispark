import { buildSchema } from 'graphql';

export const SDL = `
type Query {
    user(id: ID!): User
    users: [User!]!
    unresolved: String
}

type Mutation {
    rename(name: String!): User
}

type Subscription {
    events: Int!
}

type User {
    id: ID!
    name: String!
    friends: [User!]!
}

union Item = User
`;

export const createSchema = (sdl = SDL) => buildSchema(sdl);
