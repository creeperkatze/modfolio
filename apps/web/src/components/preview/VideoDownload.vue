<template>
	<div class="flex flex-col gap-2">
		<Button :disabled="exporting" @click="download">
			<LoaderCircle v-if="exporting" class="size-4 animate-spin" aria-hidden="true" />
			<Film v-else class="size-4" aria-hidden="true" />
			{{ t(exporting ? m.exporting.id : m.download.id) }}
		</Button>
		<Alert v-if="failed" variant="danger">{{ t(m.failed.id) }}</Alert>
	</div>
</template>

<script setup lang="ts">
import { Film, LoaderCircle } from '@lucide/vue'
import { onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { defineMessages } from '../../helpers/i18n'
import { exportCardVideo } from '../../lib/videoExport'
import Alert from '../ui/Alert.vue'
import Button from '../ui/Button.vue'

const props = defineProps<{
	url: string
	filename: string
}>()

const { t } = useI18n()
const m = defineMessages({
	download: { id: 'action.downloadVideo', defaultMessage: 'Download animation as video' },
	exporting: { id: 'action.exportingVideo', defaultMessage: 'Creating video…' },
	failed: { id: 'error.videoExport', defaultMessage: 'The video could not be created.' },
})

const exporting = ref(false)
const failed = ref(false)
const unmounted = new AbortController()
onBeforeUnmount(() => unmounted.abort())

async function download() {
	exporting.value = true
	failed.value = false
	const filename = `${props.filename}.mov`
	try {
		const video = await exportCardVideo(props.url, unmounted.signal)
		if (unmounted.signal.aborted) return
		const link = document.createElement('a')
		link.href = URL.createObjectURL(video)
		link.download = filename
		link.click()
		setTimeout(() => URL.revokeObjectURL(link.href))
	} catch (error) {
		if (unmounted.signal.aborted) return
		console.error(error)
		failed.value = true
	} finally {
		exporting.value = false
	}
}
</script>
