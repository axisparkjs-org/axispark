import { AxiSparkFactory } from '@axisparkjs/core';
import { GrpcPlugin, GrpcPluginOptionsFactory } from '@axisparkjs/grpc';
import { HttpPlugin } from '@axisparkjs/http';
import { HttpPluginOptionsFactory } from '@axisparkjs/http-express';
import { ConsoleTransport, LogLevel, SimpleFormatter } from '@axisparkjs/logger';

export const app = AxiSparkFactory.create({
    name: 'gRPC Service',
    basePath: __dirname,
    logTransports: [new ConsoleTransport({ minLevel: LogLevel.Info, formatter: new SimpleFormatter() })]
});

app.use(HttpPlugin, HttpPluginOptionsFactory.create({ port: 3000 }));
app.use(
    GrpcPlugin,
    GrpcPluginOptionsFactory.create({
        protos: [{ file: 'protos/users/v1/users.proto' }],
        url: '0.0.0.0:50051',
        rateLimit: true,
        health: true
    })
);
