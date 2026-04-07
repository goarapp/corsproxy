ALTER TABLE `proxy_logs` MODIFY COLUMN `targetUrl` longtext NOT NULL;--> statement-breakpoint
ALTER TABLE `proxy_logs` MODIFY COLUMN `requestHeaders` longtext;--> statement-breakpoint
ALTER TABLE `proxy_logs` MODIFY COLUMN `requestBody` longtext;--> statement-breakpoint
ALTER TABLE `proxy_logs` MODIFY COLUMN `responseHeaders` longtext;--> statement-breakpoint
ALTER TABLE `proxy_logs` MODIFY COLUMN `responseBody` longtext;--> statement-breakpoint
ALTER TABLE `proxy_logs` MODIFY COLUMN `userAgent` longtext;--> statement-breakpoint
ALTER TABLE `proxy_logs` MODIFY COLUMN `errorMessage` longtext;--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `rawTargetUrl` longtext;--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `clientQueryString` longtext;--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `requestContentType` varchar(255);--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `requestBodyBinary` longblob;--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `requestSize` int;--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `responseStatusText` varchar(255);--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `responseContentType` varchar(255);--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `responseContentEncoding` varchar(64);--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `responseBodyBinary` longblob;--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `responseIsBinary` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `upstreamRequestedAt` timestamp;--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `upstreamRespondedAt` timestamp;--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `origin` varchar(2048);--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `referer` longtext;--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `acceptHeader` longtext;--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `acceptLanguage` varchar(512);--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `acceptEncoding` varchar(512);--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `originalClientHeaders` longtext;--> statement-breakpoint
ALTER TABLE `proxy_logs` ADD `errorStack` longtext;