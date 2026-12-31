import { Timeout } from '@axisparkjs/engine';
import { Controller, HttpCode, HttpStatusCode, Post, UploadedFile } from '@axisparkjs/http';

/* The OpenAPI document reads the metadata of the framework: the status code, the timeout and the uploaded files. */
@Controller('files')
export class FilesController {
    @Post()
    @HttpCode(HttpStatusCode.Accepted)
    @Timeout(5000)
    upload(@UploadedFile('file') file: UploadedFile) {
        return { name: file?.originalName };
    }
}
