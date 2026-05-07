CREATE TABLE `proxy_sessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`apiKeyId` int NOT NULL,
	`apiKey` varchar(64) NOT NULL,
	`sessionId` varchar(64) NOT NULL,
	`logIds` longtext,
	`s3Url` longtext,
	`requestCount` int NOT NULL DEFAULT 0,
	`totalRequestBytes` bigint NOT NULL DEFAULT 0,
	`totalResponseBytes` bigint NOT NULL DEFAULT 0,
	`startedAt` timestamp NOT NULL DEFAULT (now()),
	`endedAt` timestamp,
	`lastActivityAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `proxy_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `proxy_sessions_sessionId_unique` UNIQUE(`sessionId`)
);
