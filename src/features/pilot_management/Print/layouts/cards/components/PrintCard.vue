<template>
  <v-col cols="auto">
    <v-card
      variant="outlined"
      class="pa-2 no-print-break d-flex flex-column"
      width="2.5in"
      color="primary"
      style="position: relative; min-height: 3.5in; height: auto"
    >
      <div class="text-black d-flex flex-column flex-grow-1">
        <slot />
      </div>
    </v-card>
  </v-col>
</template>
